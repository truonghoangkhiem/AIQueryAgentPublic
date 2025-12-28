import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

// ============= EXAM MARKDOWN QUERIES =============

export const listExamMarkdowns = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = args.limit ?? 50;
    const exams = await ctx.db
      .query("examMarkdowns")
      .order("desc")
      .take(limit);
    
    // Include LaTeX status for each exam
    const examsWithLatex = await Promise.all(
      exams.map(async (exam) => {
        const latexDoc = await ctx.db
          .query("examLatex")
          .withIndex("by_exam_filename", (q) => q.eq("examFilename", exam.filename))
          .first();
        
        return {
          ...exam,
          hasLatex: !!latexDoc,
          latexGeneratedAt: latexDoc?.createdAt,
        };
      })
    );

    return examsWithLatex;
  },
});

export const getExamMarkdown = query({
  args: { filename: v.string() },
  handler: async (ctx, args) => {
    const exam = await ctx.db
      .query("examMarkdowns")
      .withIndex("by_filename", (q) => q.eq("filename", args.filename))
      .first();
    
    if (!exam) return null;

    // Also check if it has LaTeX
    const latexDoc = await ctx.db
      .query("examLatex")
      .withIndex("by_exam_filename", (q) => q.eq("examFilename", args.filename))
      .first();

    return {
      ...exam,
      hasLatex: !!latexDoc,
      latexGeneratedAt: latexDoc?.createdAt,
    };
  },
});

export const getLatestExam = query({
  handler: async (ctx) => {
    const latestExam = await ctx.db
      .query("examMarkdowns")
      .order("desc")
      .first();
    
    if (!latestExam) return null;

    // Check if it has LaTeX
    const latexDoc = await ctx.db
      .query("examLatex")
      .withIndex("by_exam_filename", (q) => q.eq("examFilename", latestExam.filename))
      .first();

    return {
      ...latestExam,
      hasLatex: !!latexDoc,
      latexGeneratedAt: latexDoc?.createdAt,
    };
  },
});

export const getExamStats = query({
  handler: async (ctx) => {
    const totalExams = await ctx.db.query("examMarkdowns").collect();
    const totalLatex = await ctx.db.query("examLatex").collect();
    
    const totalWordCount = totalExams.reduce((sum, exam) => sum + exam.wordCount, 0);
    const totalCharacterCount = totalExams.reduce((sum, exam) => sum + exam.characterCount, 0);
    
    // Group by subject - convert to array to avoid non-ASCII field names
    const subjectMap = new Map<string, { count: number; wordCount: number }>();
    
    totalExams.forEach(exam => {
      const subject = exam.examInfo.subjectName;
      if (!subjectMap.has(subject)) {
        subjectMap.set(subject, { count: 0, wordCount: 0 });
      }
      const stats = subjectMap.get(subject)!;
      stats.count++;
      stats.wordCount += exam.wordCount;
    });
    
    // Convert to array format to avoid field name issues
    const subjectStats = Array.from(subjectMap.entries()).map(([subject, stats]) => ({
      subject,
      count: stats.count,
      wordCount: stats.wordCount
    }));

    return {
      totalExams: totalExams.length,
      totalLatexFiles: totalLatex.length,
      totalWordCount,
      totalCharacterCount,
      subjectStats,
      latestExam: totalExams.length > 0 ? totalExams[totalExams.length - 1] : null,
    };
  },
});

// ============= EXAM MARKDOWN MUTATIONS =============

export const saveExamMarkdown = mutation({
  args: {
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
  },
  handler: async (ctx, args) => {
    // Check if filename already exists
    const existingExam = await ctx.db
      .query("examMarkdowns")
      .withIndex("by_filename", (q) => q.eq("filename", args.filename))
      .first();

    if (existingExam) {
      throw new Error(`Exam with filename ${args.filename} already exists`);
    }

    const wordCount = args.markdownContent.split(/\s+/).length;
    const characterCount = args.markdownContent.length;
    const contentPreview = args.markdownContent.length > 300 
      ? args.markdownContent.substring(0, 300) + "..."
      : args.markdownContent;

    const examId = await ctx.db.insert("examMarkdowns", {
      filename: args.filename,
      examInfo: args.examInfo,
      markdownContent: args.markdownContent,
      wordCount,
      characterCount,
      contentPreview,
      createdAt: Date.now(),
    });

    return examId;
  },
});

export const deleteExamMarkdown = mutation({
  args: { filename: v.string() },
  handler: async (ctx, args) => {
    // Find the exam
    const exam = await ctx.db
      .query("examMarkdowns")
      .withIndex("by_filename", (q) => q.eq("filename", args.filename))
      .first();

    if (!exam) {
      throw new Error(`Exam with filename ${args.filename} not found`);
    }

    // Delete associated LaTeX files
    const latexDocs = await ctx.db
      .query("examLatex")
      .withIndex("by_exam_filename", (q) => q.eq("examFilename", args.filename))
      .collect();

    for (const latexDoc of latexDocs) {
      await ctx.db.delete(latexDoc._id);
    }

    // Delete the exam
    await ctx.db.delete(exam._id);

    return { success: true, deletedLatexCount: latexDocs.length };
  },
});

export const clearAllExamCache = mutation({
  handler: async (ctx) => {
    // Get all exams and LaTeX files
    const allExams = await ctx.db.query("examMarkdowns").collect();
    const allLatex = await ctx.db.query("examLatex").collect();

    // Delete all LaTeX files first
    for (const latexDoc of allLatex) {
      await ctx.db.delete(latexDoc._id);
    }

    // Delete all exams
    for (const exam of allExams) {
      await ctx.db.delete(exam._id);
    }

    return {
      success: true,
      deletedExams: allExams.length,
      deletedLatex: allLatex.length,
    };
  },
});