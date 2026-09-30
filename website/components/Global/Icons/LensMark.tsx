import Image from "next/image";

// The extension's own Marketplace icon (media/icon@2x.png), so the site and VS Code show the same mark.
export default function LensMark({ size = 30 }: { size?: number }) {
  return <Image src="/images/cleanlens-icon.png" width={size} height={size} alt="" aria-hidden="true" />;
}
