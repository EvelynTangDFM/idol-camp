type JsonObject = Record<string, unknown>;

const apiBaseUrl = process.env.SMOKE_API_BASE_URL ?? 'http://localhost:3001/api';
const username =
  process.env.SMOKE_USERNAME ?? `smoke_${new Date().toISOString().slice(0, 19)}`;
const idolName = process.env.SMOKE_IDOL_NAME ?? 'Smoke Idol';

async function api<T = JsonObject>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const text = await response.text();
  let json: unknown = {};
  try {
    json = text ? (JSON.parse(text) as unknown) : {};
  } catch {
    throw new Error(`Invalid JSON response for ${path}: ${text}`);
  }

  if (!response.ok) {
    const message =
      typeof json === 'object' && json && 'message' in json
        ? String((json as JsonObject).message)
        : `HTTP ${response.status}`;
    throw new Error(`${path} failed: ${message}`);
  }

  return json as T;
}

async function main() {
  console.log(`SMOKE start -> ${apiBaseUrl}`);

  const draw = await api<{ drawToken: string; revealedTags: unknown[] }>(
    '/gacha/draw',
    { method: 'POST' },
  );
  if (!draw.drawToken) throw new Error('drawToken missing');
  console.log(`1) gacha draw ok, tags=${draw.revealedTags.length}`);

  const confirm = await api<{
    idol: { id: string; name: string; day: number };
    user: { id: string; funds: number };
  }>('/gacha/confirm', {
    method: 'POST',
    body: JSON.stringify({
      username,
      idolName,
      drawToken: draw.drawToken,
    }),
  });
  const idolId = confirm.idol.id;
  if (!idolId) throw new Error('idolId missing after confirm');
  console.log(`2) gacha confirm ok, idolId=${idolId}, funds=${confirm.user.funds}`);

  const gameState = await api<{ idol: { day: number }; marketActions: JsonObject[] }>(
    `/game/state/${idolId}`,
  );
  console.log(
    `3) game state ok, day=${gameState.idol.day}, actions=${gameState.marketActions.length}`,
  );

  const schedule = await api<{ schedules: JsonObject[] }>(`/schedule/${idolId}`);
  console.log(`4) schedule ok, count=${schedule.schedules.length}`);

  const marketActions = await api<{ actions: Array<{ actionId: string; costFunds: number }> }>(
    '/market/actions',
  );
  if (!marketActions.actions.length) throw new Error('No market actions found');
  const firstAction = marketActions.actions[0];
  console.log(
    `5) market actions ok, first=${firstAction.actionId}, cost=${firstAction.costFunds}`,
  );

  const execute = await api<{ queued: boolean; settleAt: number }>('/market/execute', {
    method: 'POST',
    body: JSON.stringify({
      idolId,
      actionId: firstAction.actionId,
    }),
  });
  console.log(
    `6) market execute ok, queued=${execute.queued}, settleAt=${new Date(
      execute.settleAt,
    ).toISOString()}`,
  );

  console.log('SMOKE passed');
}

void main().catch((error) => {
  console.error(`SMOKE failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
