import Image from "next/image";
import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted p-4">
      <div className="flex w-full flex-col items-center gap-y-8">
        <Link href="/">
          <Image
            src="/your-logo.svg"
            alt="Your Company Logo"
            width={120}
            height={40}
            priority
          />
        </Link>
        {children}
      </div>
    </main>
  );
}
