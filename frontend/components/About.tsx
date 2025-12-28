"use client";
import React from "react";

import Vincent from "../app/assets/img/Vincent.jpg";

import { AnimatedTooltip } from "./ui/animated-tooltip";
const people = [
  {
    id: 1,
    name: "Vincent",
    designation: "https://github.com/truonghoangkhiem",
    image: Vincent.src,
  },
];

export function About() {
  return (
    <div className="flex flex-row items-center justify-center mb-10 w-full">
      <AnimatedTooltip items={people} />
    </div>
  );
}