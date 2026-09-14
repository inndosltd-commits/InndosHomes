import { type User, type InsertUser } from "@workspace/db";
import { db, users, isMysql } from "@workspace/db";
import { eq } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
}

export class DbStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    if (isMysql) {
      await db.insert(users).values(insertUser);
      const [user] = await db.select().from(users).where(eq(users.email, insertUser.email));
      return user;
    }
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }
}

export const storage = new DbStorage();
