"use client";

import React from "react";
import { useTheme } from "@/context/ThemeContext";

interface WappyLogoProps {
  variant?: "wordmark" | "icon";
  className?: string;
}

export function WappyLogo({ variant = "wordmark", className = "h-6 w-auto" }: WappyLogoProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const src =
    variant === "icon"
      ? isDark
        ? "/brand/wappy-icon-white.svg"
        : "/brand/wappy-icon-black.svg"
      : isDark
      ? "/brand/wappy-wordmark-white.svg"
      : "/brand/wappy-wordmark-black.svg";

  return (
    <img
      src={src}
      alt="Wappy"
      className={`select-none object-contain ${className}`}
      draggable={false}
    />
  );
}
