import mongoose from "mongoose";

export const REFRESH_REVOKE_REASONS = Object.freeze([
  "rotated",
  "logout",
  "reuse_detected",
  "password_changed",
  "user_deactivated",
  "admin_revoked"
]);

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    tokenHash: {
      type: String,
      required: true
    },
    familyId: {
      type: String,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true
    },
    revokedAt: {
      type: Date,
      default: null
    },
    revokedReason: {
      type: String,
      enum: [...REFRESH_REVOKE_REASONS, null],
      default: null
    },
    replacedByTokenHash: {
      type: String,
      default: null
    },
    userAgent: {
      type: String,
      default: "",
      maxlength: 512
    },
    ipAddress: {
      type: String,
      default: "",
      maxlength: 64
    }
  },
  {
    timestamps: true
  }
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ userId: 1, expiresAt: 1 });
refreshTokenSchema.index({ familyId: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const RefreshToken =
  mongoose.models.RefreshToken || mongoose.model("RefreshToken", refreshTokenSchema);

export default RefreshToken;
