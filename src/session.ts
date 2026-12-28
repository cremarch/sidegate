import { connect, SshError, type SshConnection, type SshHostKey, type SshShell } from '@osuki-dev/react-native-ssh';

import { loadKnownHost, loadOrCreatePrivateKey, saveKnownHost, type Settings } from './store';

/**
 * 接続の状態。遷移の設計と検査は docs/reconnect.md と docs/reconnect/Reconnect.tla。
 * 設定画面を開いている間 (仕様の「休止」) は Session そのものが存在しない。
 */
export type Phase =
  | { kind: 'connecting' }
  | { kind: 'awaitingTrust'; hostKey: SshHostKey }
  | { kind: 'connected' }
  /** 前面にいれば、タイマーが切れたときに自動でやり直す。 */
  | { kind: 'waiting'; reason: string }
  /** 利用者が操作するまで何もしない。 */
  | { kind: 'stopped'; reason: string };

type Handlers = {
  onPhase: (phase: Phase) => void;
  onData: (data: Uint8Array) => void;
};

type TrustAnswer = 'trusted' | 'declined';
type HostKeyResult = TrustAnswer | 'mismatch';

const PROBE_TIMEOUT_MS = 3000;
const MAX_RETRY_DELAY_MS = 30000;
/**
 * 回線が黙って切れたことに気づくまでの時間を決める。既定 (15 秒 × 3 回) では
 * 数十秒のあいだ、切れた画面に「接続中」と出たまま入力が届かなかった。
 */
const KEEPALIVE_INTERVAL_MS = 5000;
const KEEPALIVE_MAX = 3;
/** 初回は利用者が指紋を見比べる時間が要る。 */
const FIRST_CONNECT_TIMEOUT_MS = 120000;

const NEW_LINE = new Uint8Array([0x0d, 0x0a]);

function retryDelay(failures: number): number {
  return Math.min(1000 * 2 ** (failures - 1), MAX_RETRY_DELAY_MS);
}

export class Session {
  private phase: Phase = { kind: 'connecting' };
  /** いまの試行。新しい試行を始めるか dispose すると、古いほうは中断される。 */
  private attempt: AbortController | null = null;
  private connection: SshConnection | null = null;
  private shell: SshShell | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private answerTrust: ((answer: TrustAnswer) => void) | null = null;
  private failures = 0;
  private foreground = true;
  private connectedBefore = false;
  private size = { cols: 80, rows: 24 };

  constructor(
    private readonly settings: Settings,
    private readonly handlers: Handlers,
  ) {}

  start(): void {
    void this.connect();
  }

  /** 接続先を変えて作り直すときと、アプリを閉じるとき。接続もタイマーも残さない。 */
  dispose(): void {
    this.attempt?.abort();
    this.attempt = null;
    this.clearTimer();
    this.answerTrust?.('declined');
    this.closeConnection();
  }

  write(data: Uint8Array): void {
    this.shell?.write(data);
  }

  resize(cols: number, rows: number): void {
    this.size = { cols, rows };
    this.shell?.resize(cols, rows);
  }

  retryNow(): void {
    if (this.phase.kind !== 'waiting' && this.phase.kind !== 'stopped') return;
    this.failures = 0;
    void this.connect();
  }

  acceptTrust(): void {
    this.answerTrust?.('trusted');
  }

  declineTrust(): void {
    this.answerTrust?.('declined');
  }

  /** 背面では接続を切らず、再試行のタイマーだけ止める。 */
  enterBackground(): void {
    this.foreground = false;
    this.clearTimer();
  }

  /** 切れたまま止まっていたら待たずにつなぎ直す。つながっているつもりなら確かめる。 */
  enterForeground(): void {
    this.foreground = true;
    if (this.phase.kind === 'waiting' || this.phase.kind === 'stopped') {
      this.failures = 0;
      void this.connect();
    } else if (this.phase.kind === 'connected') {
      void this.probe();
    }
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.handlers.onPhase(phase);
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private closeConnection(): void {
    this.shell = null;
    void this.connection?.disconnect();
    this.connection = null;
  }

  private wait(reason: string): void {
    this.closeConnection();
    this.failures += 1;
    this.setPhase({ kind: 'waiting', reason });
    if (this.foreground) this.timer = setTimeout(() => void this.connect(), retryDelay(this.failures));
  }

  private stop(reason: string): void {
    this.closeConnection();
    this.setPhase({ kind: 'stopped', reason });
  }

  private async connect(): Promise<void> {
    this.attempt?.abort();
    const attempt = new AbortController();
    this.attempt = attempt;
    // 古い試行があとから何を返しても、状態には触らせない。
    const current = () => this.attempt === attempt;
    this.clearTimer();
    this.answerTrust?.('declined');
    this.closeConnection();
    this.setPhase({ kind: 'connecting' });

    let hostKey: HostKeyResult | null = null;
    try {
      const known = await loadKnownHost();
      const privateKey = await loadOrCreatePrivateKey();
      if (!current()) return;
      const connection = await connect({
        host: this.settings.host,
        port: this.settings.port,
        username: this.settings.username,
        auth: { type: 'privateKey', privateKey },
        verifyHostKey: async (key) => {
          hostKey = await this.checkHostKey(key, current);
          return hostKey === 'trusted';
        },
        hostKeyAlgorithms: known ? [known.algorithm] : undefined,
        connectTimeoutMs: known ? undefined : FIRST_CONNECT_TIMEOUT_MS,
        keepaliveIntervalMs: KEEPALIVE_INTERVAL_MS,
        keepaliveMax: KEEPALIVE_MAX,
        onDisconnected: () => {
          // 接続を開く途中で切れた場合は、openShell の失敗として扱われる。
          if (current() && this.phase.kind === 'connected') this.wait('接続が切れました');
        },
        signal: attempt.signal,
      });
      if (!current()) {
        void connection.disconnect();
        return;
      }
      this.connection = connection;
      const shell = await connection.openShell(
        {
          ...this.size,
          command: this.settings.command.trim() || undefined,
          // これがないとシェルが UTF-8 を知らず、日本語の入力が文字化けする。
          env: { LANG: 'en_US.UTF-8' },
        },
        {
          onData: (data) => {
            if (current()) this.handlers.onData(new Uint8Array(data));
          },
          onClosed: (exitCode) => {
            if (!current() || this.phase.kind !== 'connected') return;
            // 終了コードがあれば相手側でコマンドが終わった。なければ回線が切れた。
            if (exitCode === undefined) this.wait('接続が切れました');
            else this.stop(exitReason(exitCode));
          },
        },
      );
      if (!current()) return;
      this.shell = shell;
      shell.resize(this.size.cols, this.size.rows);
      this.failures = 0;
      // つなぎ直したときは、前の画面の続きに重ならないよう行を改める。
      if (this.connectedBefore) this.handlers.onData(NEW_LINE);
      this.connectedBefore = true;
      this.setPhase({ kind: 'connected' });
    } catch (error) {
      if (!current()) return;
      this.answerTrust?.('declined');
      if (hostKey === 'mismatch') {
        this.stop(
          '接続先の指紋が登録と違います。別の機械につながっているおそれがあります。接続先を変えた覚えがあるときだけ、設定で登録を消してください',
        );
      } else if (hostKey === 'declined') {
        this.stop('接続を取りやめました');
      } else if (SshError.is(error, 'AUTH_FAILED')) {
        this.stop('認証に失敗しました。公開鍵が Mac に登録されているか確認してください');
      } else if (SshError.is(error, 'TIMEOUT') || SshError.is(error, 'CONNECT')) {
        this.wait('接続先に届きません');
      } else {
        this.wait(error instanceof Error ? error.message : String(error));
      }
    }
  }

  /** 初回は指紋を見せて承認を求め、以後は保存した指紋と一致するときだけ通す。 */
  private async checkHostKey(key: SshHostKey, current: () => boolean): Promise<HostKeyResult> {
    const known = await loadKnownHost();
    if (known) return known.fingerprint === key.fingerprint ? 'trusted' : 'mismatch';
    if (!current()) return 'declined';
    const answer = await new Promise<TrustAnswer>((resolve) => {
      this.answerTrust = (value) => {
        this.answerTrust = null;
        resolve(value);
      };
      this.setPhase({ kind: 'awaitingTrust', hostKey: key });
    });
    if (answer !== 'trusted' || !current()) return 'declined';
    await saveKnownHost({
      algorithm: key.algorithm,
      fingerprint: key.fingerprint,
    });
    this.setPhase({ kind: 'connecting' });
    return 'trusted';
  }

  /**
   * 背面にいる間に、知らせなしで接続が通じなくなることがある。
   * 何もしないコマンドを投げて、時間内に返らなければ切れたものとして扱う。
   */
  private async probe(): Promise<void> {
    const attempt = this.attempt;
    const connection = this.connection;
    if (!connection) return;
    const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), PROBE_TIMEOUT_MS));
    const answered = connection.exec('true').then(
      () => true,
      () => false,
    );
    const alive = await Promise.race([answered, timeout]);
    if (alive || this.attempt !== attempt || this.phase.kind !== 'connected') return;
    this.failures = 0;
    void this.connect();
  }
}

// 0 以外で終わったコマンドは、たいてい理由を画面に書いている。
function exitReason(exitCode: number): string {
  if (exitCode === 0) return 'コマンドが終了しました';
  return `コマンドが終了しました(終了コード ${exitCode})。画面のメッセージを確認してください`;
}
