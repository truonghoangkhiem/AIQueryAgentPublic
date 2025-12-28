import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

// ============= EXAM LATEX QUERIES =============

export const getExamLatex = query({
  args: { filename: v.string() },
  handler: async (ctx, args) => {
    const latexDoc = await ctx.db
      .query("examLatex")
      .withIndex("by_exam_filename", (q) => q.eq("examFilename", args.filename))
      .first();
    
    if (!latexDoc) return null;

    // Check if LaTeX is still valid (within 24 hours)
    const now = Date.now();
    const hoursOld = (now - latexDoc.createdAt) / (1000 * 60 * 60);
    const isValid = hoursOld < 24;

    return {
      ...latexDoc,
      isValid,
      hoursOld: Math.round(hoursOld * 10) / 10, // Round to 1 decimal
    };
  },
});

export const hasExamLatex = query({
  args: { filename: v.string() },
  handler: async (ctx, args) => {
    const latexDoc = await ctx.db
      .query("examLatex")
      .withIndex("by_exam_filename", (q) => q.eq("examFilename", args.filename))
      .first();
    
    if (!latexDoc) return { hasLatex: false };

    // Check if LaTeX is still valid (within 24 hours)
    const now = Date.now();
    const hoursOld = (now - latexDoc.createdAt) / (1000 * 60 * 60);
    const isValid = hoursOld < 24;

    return {
      hasLatex: true,
      isValid,
      createdAt: latexDoc.createdAt,
      hoursOld: Math.round(hoursOld * 10) / 10,
    };
  },
});

export const listExamLatex = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = args.limit ?? 50;
    const latexDocs = await ctx.db
      .query("examLatex")
      .order("desc")
      .take(limit);

    return latexDocs.map(doc => {
      const now = Date.now();
      const hoursOld = (now - doc.createdAt) / (1000 * 60 * 60);
      const isValid = hoursOld < 24;

      return {
        ...doc,
        isValid,
        hoursOld: Math.round(hoursOld * 10) / 10,
      };
    });
  },
});

// ============= EXAM LATEX MUTATIONS =============

export const saveExamLatex = mutation({
  args: {
    examFilename: v.string(),
    latexContent: v.string(),
    markdownPreview: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Find the corresponding exam markdown
    const examMarkdown = await ctx.db
      .query("examMarkdowns")
      .withIndex("by_filename", (q) => q.eq("filename", args.examFilename))
      .first();

    if (!examMarkdown) {
      throw new Error(`Exam markdown with filename ${args.examFilename} not found`);
    }

    // Check if LaTeX already exists for this exam
    const existingLatex = await ctx.db
      .query("examLatex")
      .withIndex("by_exam_filename", (q) => q.eq("examFilename", args.examFilename))
      .first();

    if (existingLatex) {
      // Update existing LaTeX
      await ctx.db.patch(existingLatex._id, {
        latexContent: args.latexContent,
        createdAt: Date.now(),
        markdownPreview: args.markdownPreview || examMarkdown.contentPreview.substring(0, 200),
      });
      return existingLatex._id;
    } else {
      // Create new LaTeX entry
      const latexId = await ctx.db.insert("examLatex", {
        examFilename: args.examFilename,
        examMarkdownId: examMarkdown._id,
        latexContent: args.latexContent,
        createdAt: Date.now(),
        markdownPreview: args.markdownPreview || examMarkdown.contentPreview.substring(0, 200),
      });
      return latexId;
    }
  },
});

export const deleteExamLatex = mutation({
  args: { filename: v.string() },
  handler: async (ctx, args) => {
    const latexDoc = await ctx.db
      .query("examLatex")
      .withIndex("by_exam_filename", (q) => q.eq("examFilename", args.filename))
      .first();

    if (!latexDoc) {
      throw new Error(`LaTeX for exam ${args.filename} not found`);
    }

    await ctx.db.delete(latexDoc._id);
    return { success: true };
  },
});

export const clearAllLatexCache = mutation({
  handler: async (ctx) => {
    const allLatex = await ctx.db.query("examLatex").collect();

    for (const latexDoc of allLatex) {
      await ctx.db.delete(latexDoc._id);
    }

    return {
      success: true,
      deletedCount: allLatex.length,
    };
  },
});

// ============= UTILITY FUNCTIONS =============

export const getLatexStats = query({
  handler: async (ctx) => {
    const allLatex = await ctx.db.query("examLatex").collect();
    const now = Date.now();
    
    let validCount = 0;
    let expiredCount = 0;
    
    allLatex.forEach(doc => {
      const hoursOld = (now - doc.createdAt) / (1000 * 60 * 60);
      if (hoursOld < 24) {
        validCount++;
      } else {
        expiredCount++;
      }
    });

    return {
      totalLatexFiles: allLatex.length,
      validLatexFiles: validCount,
      expiredLatexFiles: expiredCount,
      latestLatex: allLatex.length > 0 ? allLatex[allLatex.length - 1] : null,
    };
  },
});