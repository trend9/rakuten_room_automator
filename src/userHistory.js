import fs from 'fs';
import path from 'path';

const HISTORY_PATH = path.resolve('storage/user_history.json');
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

export function loadUserHistory() {
  if (fs.existsSync(HISTORY_PATH)) {
    try {
      const data = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf-8'));
      if (data && typeof data.users === 'object') {
        return data;
      }
    } catch (e) {
      console.warn('⚠️ user_history.json の読み込みに失敗しました。初期化します。');
    }
  }
  return { users: {} };
}

export function saveUserHistory(history) {
  const dir = path.dirname(HISTORY_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const now = Date.now();
  for (const [username, info] of Object.entries(history.users)) {
    if (!info || !info.lastReactedAt || (now - info.lastReactedAt > RETENTION_MS)) {
      delete history.users[username];
    }
  }

  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), 'utf-8');
}

/**
 * 指定ユーザーが直近7日以内に反応済み（いいね・コメント・フォロー）か判定する
 */
export function isRecentlyReacted(username, days = 7) {
  if (!username) return false;
  const history = loadUserHistory();
  const entry = history.users[username];
  if (!entry || !entry.lastReactedAt) return false;
  const windowMs = days * 24 * 60 * 60 * 1000;
  return (Date.now() - entry.lastReactedAt) < windowMs;
}

/**
 * ユーザーへの反応（like / comment / follow）を記録する
 */
export function recordUserReaction(username, action) {
  if (!username) return;
  const history = loadUserHistory();
  const existing = history.users[username] || { lastReactedAt: 0, actions: [] };
  existing.lastReactedAt = Date.now();
  if (action && !existing.actions.includes(action)) {
    existing.actions.push(action);
  }
  history.users[username] = existing;
  saveUserHistory(history);
}

/**
 * 指定ユーザーのROOMページを開いて「フォローする」ボタンをクリックする
 */
export async function followUser(context, username) {
  if (!username) return false;
  const followPage = await context.newPage();
  try {
    const profileUrl = `https://room.rakuten.co.jp/${username}/items`;
    console.log(`👤 フォロー確認のためユーザーページへ遷移: ${profileUrl}`);
    await followPage.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    await followPage.waitForTimeout(2500);

    // 「フォローする」ボタンを探索（「フォロー中」は除外）
    const followBtn = followPage.locator('button:has-text("フォローする"), a:has-text("フォローする")').first();
    if (await followBtn.count() > 0 && await followBtn.isVisible()) {
      const btnText = (await followBtn.innerText().catch(() => '')).trim();
      if (btnText === 'フォローする' || (btnText.includes('フォローする') && !btnText.includes('フォロー中'))) {
        await followBtn.scrollIntoViewIfNeeded().catch(() => {});
        await followPage.waitForTimeout(800);
        await followBtn.click({ force: true });
        await followPage.waitForTimeout(1500);
        recordUserReaction(username, 'follow');
        console.log(`➕ ${username} さんをフォローしました！`);
        return true;
      }
    }
    console.log(`ℹ️ ${username} さんは既にフォロー済みか、フォローボタンが見つかりませんでした。`);
    return false;
  } catch (err) {
    console.warn(`⚠️ ${username} さんのフォロー処理中にエラー:`, err.message);
    return false;
  } finally {
    await followPage.close().catch(() => {});
  }
}
