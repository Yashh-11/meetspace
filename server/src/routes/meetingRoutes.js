import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import {
  createMeeting,
  listMeetings,
  getMeeting,
  issueToken,
  issueLobbyToken,
  endMeeting,
  getMessages,
} from '../controllers/meetingController.js';

const tokenLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many join attempts. Please wait a moment.' },
});

export const meetingRouter = Router();

meetingRouter.post('/', requireAuth, createMeeting);
meetingRouter.get('/', requireAuth, listMeetings);
meetingRouter.get('/:code', getMeeting);
meetingRouter.post('/:code/token', tokenLimiter, issueToken);
meetingRouter.post('/:code/lobby-token', tokenLimiter, issueLobbyToken);
meetingRouter.patch('/:code/end', requireAuth, endMeeting);
meetingRouter.get('/:code/messages', getMessages);
