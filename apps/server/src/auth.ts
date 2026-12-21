import { Router, type RequestHandler } from "express";
import { PrismaClient, Prisma } from "@prisma/client";
import { createClient } from "redis";
import argon from "argon2";
import jwt from "jsonwebtoken";
import { z } from "zod";
import pino from "pino";

export const log = pino();
export const db = new PrismaClient();
export const cache = createClient({
  url: z.url().parse(process.env.REDIS_URL),
});
cache.on("error", () => log.error("Redis unavailable"));
const secret = z.string().min(32).parse(process.env.JWT_SECRET);
const credentials = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(8).max(128),
});
const profile = { id: true, name: true, email: true, role: true };
export const auth = Router();
for (const mode of ["signup", "login"]) {
  auth.post("/" + mode, async (req, res) => {
    const key = "auth:" + req.ip;
    const hits = await cache.incr(key);
    if (hits === 1) await cache.expire(key, 60);
    if (hits > 30) return res.sendStatus(429);
    const input = credentials.safeParse(req.body);
    if (!input.success)
      return res
        .status(400)
        .json({ error: "Check email and password (8–128 characters)" });
    const { email, password } = input.data;
    let user;
    if (mode === "signup") {
      const name = z.string().trim().min(1).max(50).safeParse(req.body.name);
      if (!name.success) return res.status(400).json({ error: "Enter a name" });
      try {
        user = await db.user.create({
          data: {
            name: name.data,
            email,
            passwordHash: await argon.hash(password, { type: argon.argon2id }),
          },
          select: profile,
        });
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === "P2002"
        )
          return res.status(409).json({ error: "Email already registered" });
        throw e;
      }
    } else {
      const row = await db.user.findUnique({ where: { email } });
      if (!row || !(await argon.verify(row.passwordHash, password)))
        return res.status(401).json({ error: "Invalid credentials" });
      user = { id: row.id, name: row.name, email: row.email, role: row.role };
    }
    res.json({
      user,
      token: jwt.sign({}, secret, { subject: user.id, expiresIn: "12h" }),
    });
  });
}
export const requireUser: RequestHandler = async (req, res, next) => {
  let id;
  try {
    const token =
      req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1] ?? "";
    id = jwt.verify(token, secret, { algorithms: ["HS256"] }).sub;
  } catch {
    return res.sendStatus(401);
  }
  if (typeof id !== "string") return res.sendStatus(401);
  const user = await db.user.findUnique({ where: { id }, select: profile });
  if (!user) return res.sendStatus(401);
  res.locals.user = user;
  next();
};
auth.get("/me", requireUser, (_, res) => res.json({ user: res.locals.user }));
