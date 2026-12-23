import mongoose from 'mongoose';

const meetingSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    hostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ['scheduled', 'live', 'ended'], default: 'scheduled', index: true },
    scheduledAt: { type: Date, default: null },
    waitingRoom: { type: Boolean, default: false },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

meetingSchema.index({ hostId: 1, createdAt: -1 });

export const Meeting = mongoose.model('Meeting', meetingSchema);
