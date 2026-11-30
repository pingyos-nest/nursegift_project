import { Suspense } from "react";
import PageSkeleton from "../loading";
import { getCurrentUser } from "@/lib/auth/guard";
import { countWinners, getAllGifts, getGroups } from "@/lib/data/admin";
import { PageHeader } from "@/components/admin/layout-bits";
import { GiftManager } from "./gift-manager";

export const metadata = { title: "จัดการของรางวัล" };

async function GiftsPageContent() {
  await getCurrentUser();
  const [mainGifts, groups, mainWinners] = await Promise.all([getAllGifts(), getGroups(), countWinners("main")]);

  return (
    <>
      <PageHeader title="จัดการของรางวัล" subtitle="Manage Prizes and Categories" />
      <GiftManager kind="main" gifts={mainGifts} groups={groups} winners={mainWinners} />
    </>
  );
}

export default function GiftsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GiftsPageContent />
    </Suspense>
  );
}
