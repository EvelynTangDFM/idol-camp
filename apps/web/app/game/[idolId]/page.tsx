import { GameLayout } from "@/components/game/game-layout";

export default async function GamePage({
  params,
}: {
  params: Promise<{ idolId: string }>;
}) {
  const { idolId } = await params;
  return <GameLayout idolId={idolId} />;
}
