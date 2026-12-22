import { getFirestore, isFirebaseConfigured } from '../config/firebase.js';

const COLLECTION = 'voice_embeddings';
const MAX_IN_MEMORY_EMBEDDINGS = 2000;

// Bounded in-memory embedding cache for fallback / sandbox
const inMemoryEmbeddings = [];

function createUniqueEmbeddingId() {
  return `mem_emb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function addToMemoryCache(record) {
  inMemoryEmbeddings.unshift(record);
  if (inMemoryEmbeddings.length > MAX_IN_MEMORY_EMBEDDINGS) {
    inMemoryEmbeddings.length = MAX_IN_MEMORY_EMBEDDINGS;
  }
}

function deduplicateCandidates(items) {
  const seen = new Set();
  const unique = [];
  for (const item of items) {
    const dedupKey = item.sourceId ? `src:${item.sourceId}` : `id:${item.id}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    unique.push(item);
  }
  return unique;
}

export async function ingestEmbedding({ userId = 'default_user', sourceId = null, text = '', embedding = [] }) {
  if (!text || !embedding) {
    throw new Error('text and embedding required');
  }

  // Always store in bounded inMemoryEmbeddings for fast local retrieval
  const memRecord = {
    id: createUniqueEmbeddingId(),
    userId,
    sourceId,
    text,
    embedding,
    createdAt: new Date()
  };
  addToMemoryCache(memRecord);

  if (!isFirebaseConfigured()) {
    return { success: true, mode: 'in_memory_sandbox', id: memRecord.id };
  }

  try {
    const db = getFirestore();
    const doc = await db.collection(COLLECTION).add({
      userId,
      sourceId,
      text,
      embedding,
      createdAt: new Date()
    });
    return { success: true, id: doc.id };
  } catch (err) {
    console.warn('⚠️ Firestore vector ingest fallback:', err.message);
    return { success: true, mode: 'in_memory_fallback', id: memRecord.id };
  }
}

export async function queryTopK({ userId = 'default_user', queryEmbedding = [], k = 5, windowDays = 365 }) {
  function cosine(a, b) {
    let num = 0; let ad = 0; let bd = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      num += a[i] * b[i];
      ad += a[i] * a[i];
      bd += b[i] * b[i];
    }
    return num / (Math.sqrt(ad) * Math.sqrt(bd) + 1e-12);
  }

  const memCandidates = inMemoryEmbeddings.filter(e => e.userId === userId);
  let firestoreCandidates = [];

  if (isFirebaseConfigured()) {
    try {
      const db = getFirestore();
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - windowDays);

      const snapshot = await db.collection(COLLECTION)
        .where('userId', '==', userId)
        .where('createdAt', '>=', cutoff)
        .get();

      snapshot.forEach(doc => firestoreCandidates.push({ id: doc.id, ...doc.data() }));
    } catch (e) {
      console.warn('⚠️ Firestore queryTopK fallback:', e.message);
    }
  }

  const candidates = deduplicateCandidates([...firestoreCandidates, ...memCandidates]);

  const scored = candidates.map(c => ({
    id: c.id,
    text: c.text,
    score: cosine(queryEmbedding, c.embedding || [])
  }));

  scored.sort((a, b) => b.score - a.score);
  return { success: true, results: scored.slice(0, k) };
}

export async function fetchAllForUser(userId = 'default_user') {
  const memOut = inMemoryEmbeddings.filter(e => e.userId === userId);
  let firestoreOut = [];

  if (isFirebaseConfigured()) {
    try {
      const db = getFirestore();
      const snapshot = await db.collection(COLLECTION).where('userId', '==', userId).orderBy('createdAt', 'desc').get();
      snapshot.forEach(d => firestoreOut.push({ id: d.id, ...d.data() }));
    } catch (e) {
      console.warn('⚠️ Firestore fetchAllForUser fallback:', e.message);
    }
  }
  return deduplicateCandidates([...firestoreOut, ...memOut]);
}

export async function removeEmbeddingBySourceId(sourceId) {
  if (!sourceId) return;
  // 1. In-memory embeddings removal
  for (let i = inMemoryEmbeddings.length - 1; i >= 0; i--) {
    if (inMemoryEmbeddings[i].sourceId === sourceId || inMemoryEmbeddings[i].id === sourceId) {
      inMemoryEmbeddings.splice(i, 1);
    }
  }

  // 2. Firestore embeddings removal (awaited safely)
  if (isFirebaseConfigured()) {
    try {
      const db = getFirestore();
      const snapshot = await db.collection(COLLECTION).where('sourceId', '==', sourceId).get();
      const deletes = [];
      snapshot.forEach(d => deletes.push(d.ref.delete()));
      await Promise.allSettled(deletes);
    } catch (e) {
      console.warn('⚠️ Firestore vector remove fallback:', e.message);
    }
  }
}
