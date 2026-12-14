"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { requestPracticeFullscreen } from "@/lib/gym/fullscreen";

export function PracticeEntryLink(props: Omit<ComponentProps<typeof Link>, "onClick">) {
  return <Link prefetch={false} {...props} onClick={requestPracticeFullscreen} />;
}
