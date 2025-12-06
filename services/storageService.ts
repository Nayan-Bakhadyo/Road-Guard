import { openDB, DBSchema } from 'idb';
import { PotholeRecord } from '../types';

interface RoadGuardDB extends DBSchema {
  potholes: {
    key: string;
    value: PotholeRecord;
    indexes: { 'by-timestamp': number };
  };
}

const DB_NAME = 'roadguard-edge-db';
const STORE_NAME = 'potholes';

export const initDB = async () => {
  return openDB<RoadGuardDB>(DB_NAME, 1, {
    upgrade(db) {
      const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      store.createIndex('by-timestamp', 'timestamp');
    },
  });
};

export const saveRecord = async (record: PotholeRecord) => {
  const db = await initDB();
  await db.put(STORE_NAME, record);
};

export const getAllRecords = async (): Promise<PotholeRecord[]> => {
  const db = await initDB();
  return db.getAllFromIndex(STORE_NAME, 'by-timestamp');
};

export const clearRecords = async () => {
  const db = await initDB();
  await db.clear(STORE_NAME);
};
