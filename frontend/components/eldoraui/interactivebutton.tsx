"use client";

import React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface InteractiveHoverButtonProps {
  text?: string;
  className?: string;
  onClick?: (event: React.MouseEvent<HTMLDivElement, MouseEvent>) => void;
  Icon?: React.ElementType;
  disabled?: boolean;
}

export function InteractiveHoverButton({
  text = "Bắt đầu Miễn phí", // Đã dịch
  className,
  onClick,
  Icon,
  disabled = false,
}: InteractiveHoverButtonProps = {}) {
  const प्रभावीOnClick = disabled ? undefined : onClick;

  return (
    <div
      onClick={ प्रभावीOnClick}
      className={cn(
        "group relative w-auto min-w-[200px] max-w-[38vh] cursor-pointer overflow-hidden rounded-full bg-white p-2 text-center font-semibold text-black",
        "flex items-center justify-center",
        disabled ? "cursor-not-allowed opacity-60" : "hover:shadow-lg",
        className
      )}
      role="button"
      tabIndex={onClick && !disabled ? 0 : -1}
      aria-disabled={disabled}
      onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
        if (onClick && !disabled && (e.key === "Enter" || e.key === " ")) {
          onClick(e as unknown as React.MouseEvent<HTMLDivElement, MouseEvent>);
        }
      }}
    >
      <span className="inline-block text-2xl translate-x-1 transition-all duration-300 group-hover:translate-x-12 group-hover:opacity-0">
        {text}
      </span>
      <div className={cn(
        "absolute top-0 z-10 flex h-full w-full items-center justify-center gap-2 text-white opacity-0 transition-all duration-300",
        !disabled && "group-hover:-translate-x-1 group-hover:opacity-100"
      )}>
        <span>{text}</span>
        {Icon ? <Icon className="h-5 w-5" /> : <ArrowRight />}
      </div>
      <div className={cn(
        "absolute left-[6%] top-[40%] h-2 w-2 scale-[1] rounded-lg transition-all duration-300",
         !disabled && "group-hover:left-[0%] group-hover:top-[0%] group-hover:h-full group-hover:w-full group-hover:scale-[1.8] group-hover:bg-gradient-to-br group-hover:from-purple-500 group-hover:to-blue-400"
      )}></div>
    </div>
  );
}