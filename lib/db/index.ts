import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";
import "dotenv/config";

const globalForDb = globalThis as unknown as {
    conn: mysql.Pool | undefined;
};

const conn = globalForDb.conn ?? mysql.createPool({
    uri: process.env.DATABASE_URL,
    connectionLimit: Number(process.env.DB_POOL_LIMIT || 25),
    waitForConnections: true,
    queueLimit: 250,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
});

if (process.env.NODE_ENV !== "production") globalForDb.conn = conn;

export const db = drizzle(conn, { schema, mode: "default" });
