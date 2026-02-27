"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type RevealedTag = {
  tagId: string;
  name: string;
  category: string;
  rarity: string;
  description: string;
};

type DrawResponse = {
  drawToken: string;
  revealedTags: RevealedTag[];
  hiddenTagCount: number;
  redraw: {
    isFree: boolean;
    costFunds: number;
  };
};

type ConfirmResponse = {
  idol: { id: string; name: string; day: number };
  user: { id: string; username: string; funds: number };
  profile: {
    persona_description: string;
    persona_prompt_additions: string[];
  };
};

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";

export function GachaScreen() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [idolName, setIdolName] = useState("");
  const [drawResult, setDrawResult] = useState<DrawResponse | null>(null);
  const [confirmResult, setConfirmResult] = useState<ConfirmResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const canConfirm = useMemo(
    () => Boolean(drawResult?.drawToken && username.trim() && idolName.trim()),
    [drawResult?.drawToken, username, idolName],
  );

  async function request<T>(path: string, init?: RequestInit) {
    const response = await fetch(`${apiBaseUrl}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...init,
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message ?? `Request failed (${response.status})`);
    }
    return data as T;
  }

  async function handleDraw(redraw: boolean) {
    setLoading(true);
    setError("");
    setConfirmResult(null);
    try {
      const path = redraw ? "/api/gacha/redraw" : "/api/gacha/draw";
      const data = await request<DrawResponse>(path, { method: "POST" });
      setDrawResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "抽卡失败");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    if (!drawResult) return;
    setLoading(true);
    setError("");
    try {
      const data = await request<ConfirmResponse>("/api/gacha/confirm", {
        method: "POST",
        body: JSON.stringify({
          username: username.trim(),
          idolName: idolName.trim(),
          drawToken: drawResult.drawToken,
        }),
      });
      setConfirmResult(data);
      router.push(`/game/${data.idol.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "确认失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6 text-zinc-100">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">Project IDOL · Gacha</h1>
        <p className="text-sm text-zinc-400">
          Milestone 2 页面骨架：输入信息、抽卡、重抽、确认并调用 Initializer Agent。
        </p>
      </header>

      <section className="grid gap-4 rounded-lg border border-zinc-800 bg-zinc-900 p-4 md:grid-cols-2">
        <label className="space-y-2">
          <span className="text-sm text-zinc-300">用户名</span>
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 outline-none"
            placeholder="manager_001"
          />
        </label>
        <label className="space-y-2">
          <span className="text-sm text-zinc-300">偶像名</span>
          <input
            value={idolName}
            onChange={(event) => setIdolName(event.target.value)}
            className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 outline-none"
            placeholder="林小桃"
          />
        </label>
        <div className="md:col-span-2 flex flex-wrap gap-3">
          <button
            disabled={loading}
            onClick={() => handleDraw(false)}
            className="rounded-md bg-indigo-500 px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {loading ? "处理中..." : "首次抽卡"}
          </button>
          <button
            disabled={loading || !drawResult}
            onClick={() => handleDraw(true)}
            className="rounded-md bg-zinc-700 px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            重抽
          </button>
          <button
            disabled={loading || !canConfirm}
            onClick={handleConfirm}
            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            确认并创建偶像
          </button>
        </div>
      </section>

      {error ? (
        <section className="rounded-lg border border-red-800 bg-red-950/40 p-3 text-sm text-red-200">
          {error}
        </section>
      ) : null}

      {drawResult ? (
        <section className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <h2 className="text-lg font-medium">抽卡结果</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {drawResult.revealedTags.map((tag) => (
              <article
                key={tag.tagId}
                className="rounded-md border border-zinc-700 bg-zinc-950 p-3"
              >
                <p className="text-xs text-zinc-400">
                  {tag.category} · {tag.rarity}
                </p>
                <p className="text-base font-medium">{tag.name}</p>
                <p className="mt-1 text-sm text-zinc-300">{tag.description}</p>
              </article>
            ))}
          </div>
          <p className="text-sm text-zinc-400">
            隐藏标签数量：{drawResult.hiddenTagCount}（不直接展示）
          </p>
          <p className="text-xs text-zinc-500">
            当前重抽费用：¥{drawResult.redraw.costFunds}
          </p>
        </section>
      ) : null}

      {confirmResult ? (
        <section className="space-y-3 rounded-lg border border-emerald-800 bg-emerald-950/20 p-4">
          <h2 className="text-lg font-medium">创建成功</h2>
          <p className="text-sm text-zinc-200">
            偶像 {confirmResult.idol.name}（ID: {confirmResult.idol.id}）已创建，
            当前 Day {confirmResult.idol.day}。
          </p>
          <p className="text-sm text-zinc-300">
            人设描述：{confirmResult.profile.persona_description}
          </p>
        </section>
      ) : null}
    </main>
  );
}
