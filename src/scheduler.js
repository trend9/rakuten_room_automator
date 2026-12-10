import { fork } from 'child_process';
import path from 'path';

const ENGAGE_PATH = path.resolve('src/engage.js');
const COMMENT_PATH = path.resolve('src/comment.js');

const MIN_INTERVAL_MS = 60 * 60 * 1000;  // 1時間
const MAX_INTERVAL_MS = 120 * 60 * 1000; // 2時間

console.log('⏰ 楽天ROOM エンゲージメント自動化ローカルスケジューラを起動しました。');
console.log('📌 コレ！（投稿・リサーチ・同期）は停止中です。');
console.log('💖 1〜2時間ごとのランダム間隔で「いいね(3)・コメント(3)・フォロー」を実行します。');

// スクリプトを順次（同期的に）実行するヘルパー関数
function runScriptSync(scriptPath) {
  return new Promise((resolve, reject) => {
    const projectRoot = path.dirname(path.dirname(path.resolve(scriptPath)));
    console.log(`\n[${new Date().toLocaleString()}] 🔄 スクリプト実行開始: ${path.basename(scriptPath)} (CWD: ${projectRoot})`);

    const child = fork(scriptPath, [], { cwd: projectRoot });

    child.on('close', (code) => {
      console.log(`[${new Date().toLocaleString()}] 🏁 スクリプト実行終了 (コード: ${code}): ${path.basename(scriptPath)}`);
      resolve(code);
    });

    child.on('error', (err) => {
      console.error(`❌ プロセス実行エラー: ${path.basename(scriptPath)}`, err);
      reject(err);
    });
  });
}

// 1〜2時間のランダムな待機時間を計算
function getRandomIntervalMs() {
  return Math.floor(Math.random() * (MAX_INTERVAL_MS - MIN_INTERVAL_MS + 1) + MIN_INTERVAL_MS);
}

// エンゲージメント統合プロセス（いいね → コメント、それぞれ対象ユーザーをフォロー）
async function runEngagementProcess() {
  console.log('\n📢 自動エンゲージメントプロセス（いいね・コメント・フォロー）を開始します。');

  try {
    // 1. 自動いいね＋フォロー巡回（上限3件）
    await runScriptSync(ENGAGE_PATH).catch((err) => {
      console.error('⚠️ engage.js 実行エラー:', err);
    });

    // 2. 自動コメント＋フォロー巡回（上限3件）
    await runScriptSync(COMMENT_PATH).catch((err) => {
      console.error('⚠️ comment.js 実行エラー:', err);
    });

    console.log(`[${new Date().toLocaleString()}] 💖 今回のエンゲージメントプロセスが完了しました。`);
  } catch (err) {
    console.error('❌ エンゲージメントプロセスの実行中に致命的なエラーが発生しました:', err);
  }
}

// ランダム間隔で再帰的にスケジュールするループ
async function scheduleLoop() {
  await runEngagementProcess();

  const waitMs = getRandomIntervalMs();
  const nextRunAt = new Date(Date.now() + waitMs);
  const waitMinutes = Math.round(waitMs / 60000);

  console.log(`\n⏳ 次回実行まで約 ${waitMinutes} 分待機します（次回予定: ${nextRunAt.toLocaleString()}）`);
  setTimeout(scheduleLoop, waitMs);
}

// 🚀 起動時に初回プロセスを即時実行し、その後1〜2時間ランダム間隔でループ
console.log('\n🚀 スケジューラー起動に伴い、初回プロセスを即時実行します...');
scheduleLoop();
