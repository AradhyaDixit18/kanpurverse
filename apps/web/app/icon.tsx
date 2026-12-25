import { ImageResponse } from "next/og";
import { AppIcon } from "../src/ui/AppIcon";
export const size = { width: 512, height: 512 };
export const contentType = "image/png";
export default function Icon() { return new ImageResponse(<AppIcon px={512} />, size); }
