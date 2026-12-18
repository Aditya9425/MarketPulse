import mongoose from "mongoose";

const contactSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60
    },
    lastName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: ""
    },
    designation: {
      type: String,
      trim: true,
      maxlength: 100,
      default: ""
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    archivedAt: {
      type: Date,
      default: null
    },
    lastEnquiryScoredAt: {
      type: Date,
      default: null
    },
    lastEnquiryScoredEventId: {
      type: String,
      trim: true,
      default: null
    },
    enquiryClaimLockId: {
      type: String,
      trim: true,
      default: null
    },
    enquiryClaimLeaseExpiresAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

contactSchema.index({ companyId: 1, archivedAt: 1 });
contactSchema.index({ email: 1 });
contactSchema.index({ firstName: 1, lastName: 1 });
contactSchema.index({ archivedAt: 1, createdAt: -1 });

const Contact = mongoose.models.Contact || mongoose.model("Contact", contactSchema);

export default Contact;
