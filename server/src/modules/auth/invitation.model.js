import mongoose from "mongoose";
import { ROLE_VALUES } from "../../constants/roles.js";

const invitationSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254
    },
    role: {
      type: String,
      enum: ROLE_VALUES,
      required: true
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    tokenHash: {
      type: String,
      required: true
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    expiresAt: {
      type: Date,
      required: true
    },
    usedAt: {
      type: Date,
      default: null
    },
    revokedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

invitationSchema.index({ tokenHash: 1 }, { unique: true });
invitationSchema.index({ email: 1, usedAt: 1 });
invitationSchema.index({ expiresAt: 1 });

const Invitation = mongoose.models.Invitation || mongoose.model("Invitation", invitationSchema);

export default Invitation;
