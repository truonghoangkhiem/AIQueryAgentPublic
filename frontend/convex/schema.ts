import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  files: defineTable({
    storageId: v.string(),
    filename: v.string(),
    contentType: v.string(),
    uploadedAt: v.number(),
  }),

  questionSessions: defineTable({
    questionHeader: v.string(),
    questionDescription: v.string(),
    fileIds: v.array(v.id("files")),
    status: v.string(),
    result: v.optional(v.string()),
    createdAt: v.number(),
    completedAt: v.optional(v.number()),
  }).index("by_status", ["status"]),

  // NEW: Slide Review
  slideReviews: defineTable({
    title: v.string(),
    fileIds: v.array(v.id("files")),
    rawVlm: v.string(),                // raw extract m/v/vi/u
    studyGuide: v.optional(v.string()),// SG JSON
    flashcards: v.optional(v.string()),// FC JSON
    practiceTest: v.optional(v.string()),// PT JSON
    riskReport: v.optional(v.string()),// RR JSON
    status: v.string(),                // draft|published
    createdAt: v.number(),
    updatedAt: v.number(),
    visibility: v.string(),            // teacher|student
  }).index("by_visibility", ["visibility"]),

  // NEW: Exam Management
  examMarkdowns: defineTable({
    filename: v.string(),
    examInfo: v.object({
      institutionName: v.string(),
      subjectName: v.string(),
      examType: v.string(),
      examDuration: v.string(),
      totalQuestions: v.string(),
      numEssayQuestions: v.string(),
      numMcqQuestions: v.string(),
      numShortAnswerQuestions: v.string(),
      examFocusDescription: v.string(),
    }),
    markdownContent: v.string(),
    wordCount: v.number(),
    characterCount: v.number(),
    contentPreview: v.string(),
    createdAt: v.number(),
  })
    .index("by_subject", ["examInfo.subjectName"])
    .index("by_created_at", ["createdAt"])
    .index("by_filename", ["filename"]),

  examLatex: defineTable({
    examFilename: v.string(),          // Reference to examMarkdowns.filename
    examMarkdownId: v.id("examMarkdowns"), // Reference to the markdown document
    latexContent: v.string(),
    createdAt: v.number(),
    markdownPreview: v.string(),
  })
    .index("by_exam_filename", ["examFilename"])
    .index("by_exam_markdown_id", ["examMarkdownId"])
    .index("by_created_at", ["createdAt"]),
});
