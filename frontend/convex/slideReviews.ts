import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const SlideJSON = v.string();

export const save = mutation({
  args: {
    title: v.string(),
    fileIds: v.array(v.id("files")),
    rawVlm: v.string(),
    studyGuide: SlideJSON,
    flashcards: SlideJSON,
    practiceTest: SlideJSON,
    riskReport: SlideJSON,
    visibility: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("slideReviews", {
      title: args.title,
      fileIds: args.fileIds,
      rawVlm: args.rawVlm,
      studyGuide: args.studyGuide,
      flashcards: args.flashcards,
      practiceTest: args.practiceTest,
      riskReport: args.riskReport,
      status: "draft",
      createdAt: now,
      updatedAt: now,
      visibility: args.visibility ?? "teacher",
    });
    return id;
  },
});

export const getById = query({
  args: { id: v.id("slideReviews") },
  handler: async (ctx, { id }) => ctx.db.get(id),
});

export const list = query({
  args: { visibility: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const base = args.visibility
      ? ctx.db.query("slideReviews").withIndex("by_visibility", q => q.eq("visibility", args.visibility!))
      : ctx.db.query("slideReviews");
    return await base.order("desc").take(args.limit ?? 50);
  },
});

export const update = mutation({
  args: {
    id: v.id("slideReviews"),
    title: v.optional(v.string()),
    studyGuide: v.optional(SlideJSON),
    flashcards: v.optional(SlideJSON),
    practiceTest: v.optional(SlideJSON),
    riskReport: v.optional(SlideJSON),
    visibility: v.optional(v.string()),
    rawVlm: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { id, ...patch } = args;
    const doc = await ctx.db.get(id);
    if (!doc) throw new Error("slideReview not found");
    await ctx.db.patch(id, { ...patch, updatedAt: Date.now() });
    return id;
  },
});

export const publish = mutation({
  args: { id: v.id("slideReviews"), publishToStudents: v.boolean() },
  handler: async (ctx, { id, publishToStudents }) => {
    const doc = await ctx.db.get(id);
    if (!doc) throw new Error("slideReview not found");
    await ctx.db.patch(id, {
      status: publishToStudents ? "published" : "draft",
      visibility: publishToStudents ? "student" : "teacher",
      updatedAt: Date.now(),
    });
    return id;
  },
});
