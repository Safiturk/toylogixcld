import Link from "next/link";
import Image from "next/image";

type BrandLogoProps = {
  className?: string;
  href?: string;
  subtitle?: string;
};

export default function BrandLogo({
  className,
  href = "/store",
  subtitle = "JUCARII & DISTRIBUTIE B2B",
}: BrandLogoProps) {
  return (
    <Link href={href} className={className} aria-label="toylogixcld">
      <Image src="/toylogix-logo.svg" alt="toylogixcld" width={780} height={190} />
      {subtitle && <small>{subtitle}</small>}
    </Link>
  );
}
