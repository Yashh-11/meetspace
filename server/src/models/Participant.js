import mongoose from 'mongoose';

const participantSchema = new mongoose.Schema(
  {
    meetingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    guestName: { type: String, default: null, trim: true, maxlength: 80 },
    role: { type: String, enum: ['host', 'participant', 'guest'], default: 'participant' },
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date, default: null },
  },
  { timestamps: true }
);

participantSchema.index({ meetingId: 1, joinedAt: -1 });

export const Participant = mongoose.model('Participant', participantSchema);
