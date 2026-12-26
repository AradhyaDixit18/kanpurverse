import { ImageResponse } from "next/og";
import { ShareCard } from "../src/ui/ShareCard";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Kanpur Chronicles: the clock tower of Kanpur against a low sun";
export default function Image() { return new ImageResponse(<ShareCard />, size); }
