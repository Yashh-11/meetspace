import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const createMeetingSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  scheduledAt: z.string().datetime({ offset: true }).optional().nullable(),
  waitingRoom: z.boolean().optional(),
});

export const guestTokenSchema = z.object({
  guestName: z.string().trim().min(2, 'Enter your name').max(80),
});

export const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(2000),
});

export const signalSchema = z.object({
  to: z.string().min(1),
  data: z.any(),
});

export const lobbyDecisionSchema = z.object({
  socketId: z.string().min(1),
});

export function formatZodError(err) {
  const first = err.issues?.[0];
  return first ? first.message : 'Invalid input';
}
