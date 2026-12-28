----------------------------- MODULE Reconnect -----------------------------
(* Sidegate の接続と再接続の状態遷移。日本語の説明は ../reconnect.md。 *)
EXTENDS Naturals

CONSTANTS
    MaxStale,    \* 結果待ちのまま捨てた接続試行を、いくつまで追うか
    CloseStale   \* 捨てた試行があとから成功したとき、その接続を閉じるか

VARIABLES
    app,         \* "foreground" | "background"
    screen,      \* "terminal" | "settings"
    phase,       \* 接続の状態 (Phases)
    pending,     \* いまの試行の結果を待っているか
    stale,       \* 捨てた試行のうち、結果がまだ届いていない数
    live,        \* アプリが「接続は開いている」と思っているか
    alive,       \* その接続が実際に通じているか
    zombie,      \* どの状態にも属さない接続が開いたままか
    timer,       \* 再試行のタイマーが動いているか
    net,         \* "up" | "down"
    trust,       \* 接続先の指紋を "unknown" | "known"
    serverKey,   \* 接続先の指紋が登録と "same" | "changed"
    auth,        \* 公開鍵が接続先に登録されていて "ok" | "bad"
    last         \* 直前に起きたこと (性質を書くための記録)

vars == <<app, screen, phase, pending, stale, live, alive, alive, zombie, timer,
          net, trust, serverKey, auth, last>>

Phases == {"idle", "connecting", "awaitingTrust", "connected", "waiting", "stopped"}

\* 端末画面が見えている
Visible == app = "foreground" /\ screen = "terminal"

Init ==
    /\ app = "foreground"
    /\ screen = "settings"          \* 初回起動は設定から始まる
    /\ phase = "idle"
    /\ pending = FALSE
    /\ stale = 0
    /\ live = FALSE
    /\ alive = FALSE
    /\ zombie = FALSE
    /\ timer = FALSE
    /\ net \in {"up", "down"}
    /\ trust = "unknown"
    /\ serverKey = "same"
    /\ auth \in {"ok", "bad"}
    /\ last = "Init"

----------------------------------------------------------------------------
(* 部品 *)

\* 新しい試行を始める
Start ==
    /\ phase' = "connecting"
    /\ pending' = TRUE
    /\ timer' = FALSE
    /\ live' = FALSE
    /\ alive' = FALSE

\* 再試行を待つ。タイマーは前面にいるときだけ動かす
Wait ==
    /\ phase' = "waiting"
    /\ timer' = (app = "foreground")

\* 接続もタイマーも止める。進行中の試行は捨てるが、結果はあとから届く
Halt ==
    /\ pending => stale < MaxStale
    /\ stale' = IF pending THEN stale + 1 ELSE stale
    /\ phase' = "idle"
    /\ pending' = FALSE
    /\ timer' = FALSE
    /\ live' = FALSE
    /\ alive' = FALSE

----------------------------------------------------------------------------
(* 利用者の操作。背面にいる間は何も操作できない *)

\* 前面に戻る。切れたまま止まっていたら、待たずにつなぎ直す (設定画面を開いていても)。
\* つながっているつもりのときは何もしない (切れていれば、切断の知らせが届く)
Foreground ==
    /\ app = "background"
    /\ app' = "foreground"
    /\ IF phase \in {"waiting", "stopped"}
          THEN Start
          ELSE UNCHANGED <<phase, pending, timer, live, alive>>
    /\ last' = "Foreground"
    /\ UNCHANGED <<screen, stale, zombie, net, trust, serverKey, auth>>

\* 背面に回る。接続は切らない。再試行のタイマーだけ止める
Background ==
    /\ app = "foreground"
    /\ app' = "background"
    /\ timer' = FALSE
    /\ last' = "Background"
    /\ UNCHANGED <<screen, phase, pending, stale, live, alive, zombie, net, trust, serverKey, auth>>

\* 設定を開く。接続はそのまま続ける
OpenSettings ==
    /\ Visible
    /\ screen' = "settings"
    /\ last' = "OpenSettings"
    /\ UNCHANGED <<app, phase, pending, stale, live, alive, zombie, timer, net, trust, serverKey, auth>>

\* 設定の「完了」。
\* reconnect: 接続先やコマンドを変えた、または指紋の登録を消したので、つなぎ直す。
\*   今の接続と進行中の試行は捨てる。初回 (まだ接続がない) は必ずつなぐ。
\* newHost: 接続先を変えたので、指紋の登録が消える。
\* つなぎ直さないときも、切れていたら待たずにやり直す
SettingsDone(reconnect, newHost) ==
    /\ app = "foreground"
    /\ screen = "settings"
    /\ screen' = "terminal"
    /\ (newHost \/ phase = "idle") => reconnect
    /\ IF reconnect
          THEN /\ pending => stale < MaxStale
               /\ stale' = IF pending THEN stale + 1 ELSE stale
               /\ Start
          ELSE /\ stale' = stale
               /\ IF phase \in {"waiting", "stopped"}
                     THEN Start
                     ELSE UNCHANGED <<phase, pending, timer, live, alive>>
    /\ IF newHost
          THEN trust' = "unknown" /\ serverKey' = "same"
          ELSE UNCHANGED <<trust, serverKey>>
    /\ last' = "SettingsDone"
    /\ UNCHANGED <<app, zombie, net, auth>>

\* 設定の「登録を消す」
ForgetHost ==
    /\ app = "foreground"
    /\ screen = "settings"
    /\ trust = "known"
    /\ trust' = "unknown"
    /\ serverKey' = "same"
    /\ last' = "ForgetHost"
    /\ UNCHANGED <<app, screen, phase, pending, stale, live, alive, alive, zombie, timer, net, auth>>

\* 「今すぐ再試行」
RetryNow ==
    /\ app = "foreground"
    /\ phase \in {"waiting", "stopped"}
    /\ Start
    /\ last' = "RetryNow"
    /\ UNCHANGED <<app, screen, stale, zombie, net, trust, serverKey, auth>>

TrustAccept ==
    /\ app = "foreground"
    /\ phase = "awaitingTrust"
    /\ phase' = "connecting"
    /\ trust' = "known"
    /\ serverKey' = "same"          \* いま見えている指紋を登録する
    /\ last' = "TrustAccept"
    /\ UNCHANGED <<app, screen, pending, stale, live, alive, zombie, timer, net, auth>>

TrustDecline ==
    /\ app = "foreground"
    /\ phase = "awaitingTrust"
    /\ phase' = "stopped"
    /\ pending' = FALSE
    /\ last' = "TrustDecline"
    /\ UNCHANGED <<app, screen, stale, live, alive, zombie, timer, net, trust, serverKey, auth>>

----------------------------------------------------------------------------
(* いまの試行の結果 *)

NeedsTrust ==
    /\ phase = "connecting"
    /\ net = "up"
    /\ trust = "unknown"
    /\ phase' = "awaitingTrust"
    /\ last' = "NeedsTrust"
    /\ UNCHANGED <<app, screen, pending, stale, live, alive, zombie, timer, net, trust, serverKey, auth>>

HostKeyMismatch ==
    /\ phase = "connecting"
    /\ net = "up"
    /\ trust = "known"
    /\ serverKey = "changed"
    /\ phase' = "stopped"
    /\ pending' = FALSE
    /\ last' = "HostKeyMismatch"
    /\ UNCHANGED <<app, screen, stale, live, alive, zombie, timer, net, trust, serverKey, auth>>

AuthFail ==
    /\ phase = "connecting"
    /\ net = "up"
    /\ trust = "known"
    /\ serverKey = "same"
    /\ auth = "bad"
    /\ phase' = "stopped"
    /\ pending' = FALSE
    /\ last' = "AuthFail"
    /\ UNCHANGED <<app, screen, stale, live, alive, zombie, timer, net, trust, serverKey, auth>>

Success ==
    /\ phase = "connecting"
    /\ net = "up"
    /\ trust = "known"
    /\ serverKey = "same"
    /\ auth = "ok"
    /\ phase' = "connected"
    /\ pending' = FALSE
    /\ live' = TRUE
    /\ alive' = TRUE
    /\ last' = "Success"
    /\ UNCHANGED <<app, screen, stale, zombie, timer, net, trust, serverKey, auth>>

\* 届かない。待ってからやり直す
TransientFail ==
    /\ phase = "connecting"
    /\ net = "down"
    /\ Wait
    /\ pending' = FALSE
    /\ last' = "TransientFail"
    /\ UNCHANGED <<app, screen, stale, live, alive, zombie, net, trust, serverKey, auth>>

\* 指紋の確認を待つうちに、試行が時間切れになる
TrustTimeout ==
    /\ phase = "awaitingTrust"
    /\ Wait
    /\ pending' = FALSE
    /\ last' = "TrustTimeout"
    /\ UNCHANGED <<app, screen, stale, live, alive, zombie, net, trust, serverKey, auth>>

Result == NeedsTrust \/ HostKeyMismatch \/ AuthFail \/ Success \/ TransientFail \/ TrustTimeout

----------------------------------------------------------------------------
(* 接続したあと、タイマー、捨てた試行 *)

\* 接続が、知らせのないまま通じなくなる。背面にいる間か、回線が落ちている間に起きる
SilentDrop ==
    /\ alive
    /\ (app = "background" \/ net = "down")
    /\ alive' = FALSE
    /\ last' = "SilentDrop"
    /\ UNCHANGED <<app, screen, phase, pending, stale, live, zombie, timer, net, trust, serverKey, auth>>

\* 切れていることにアプリが気づく (切断の知らせ、または戻ったときの確認)
Disconnected ==
    /\ phase = "connected"
    /\ ~alive
    /\ Wait
    /\ live' = FALSE
    /\ last' = "Disconnected"
    /\ UNCHANGED <<app, screen, pending, stale, alive, zombie, net, trust, serverKey, auth>>

\* 相手側でコマンドが終わった (herdr を抜けた、シェルを exit した)
SessionEnded ==
    /\ phase = "connected"
    /\ alive
    /\ phase' = "stopped"
    /\ live' = FALSE
    /\ alive' = FALSE
    /\ last' = "SessionEnded"
    /\ UNCHANGED <<app, screen, pending, stale, zombie, timer, net, trust, serverKey, auth>>

TimerFires ==
    /\ app = "foreground"
    /\ timer
    /\ Start
    /\ last' = "TimerFires"
    /\ UNCHANGED <<app, screen, stale, zombie, net, trust, serverKey, auth>>

\* 捨てた試行の結果があとから届く。成功していたら、その接続は閉じなければならない
StaleResult(ok) ==
    /\ stale > 0
    /\ stale' = stale - 1
    /\ zombie' = (zombie \/ (ok /\ ~CloseStale))
    /\ last' = "StaleResult"
    /\ UNCHANGED <<app, screen, phase, pending, live, alive, timer, net, trust, serverKey, auth>>

----------------------------------------------------------------------------
(* アプリの外で起きること *)

NetFlip ==
    /\ net' = IF net = "up" THEN "down" ELSE "up"
    /\ last' = "NetFlip"
    /\ UNCHANGED <<app, screen, phase, pending, stale, live, alive, zombie, timer, trust, serverKey, auth>>

AuthFlip ==
    /\ auth' = IF auth = "ok" THEN "bad" ELSE "ok"
    /\ last' = "AuthFlip"
    /\ UNCHANGED <<app, screen, phase, pending, stale, live, alive, zombie, timer, net, trust, serverKey>>

\* 接続先の鍵が変わる (作り直し、または別の機械へのすり替え)。
\* 開いている接続には影響しないので、接続中は起こさない
KeyChanges ==
    /\ trust = "known"
    /\ phase # "connected"
    /\ serverKey' = "changed"
    /\ last' = "KeyChanges"
    /\ UNCHANGED <<app, screen, phase, pending, stale, live, alive, zombie, timer, net, trust, auth>>

----------------------------------------------------------------------------

Next ==
    \/ Foreground \/ Background \/ OpenSettings \/ ForgetHost \/ RetryNow
    \/ \E reconnect, newHost \in BOOLEAN : SettingsDone(reconnect, newHost)
    \/ TrustAccept \/ TrustDecline
    \/ Result
    \/ SilentDrop \/ Disconnected \/ SessionEnded \/ TimerFires
    \/ \E ok \in BOOLEAN : StaleResult(ok)
    \/ NetFlip \/ AuthFlip \/ KeyChanges

\* 前面にいる間は、アプリ自身の動き (結果の受け取り、切断への気づき、タイマー) は
\* できるならいつか必ず起きる。背面では止められることがあるので、何も約束しない
Spec ==
    /\ Init /\ [][Next]_vars
    /\ WF_vars(app = "foreground" /\ Result)
    /\ WF_vars(app = "foreground" /\ Disconnected)
    /\ WF_vars(TimerFires)

----------------------------------------------------------------------------
(* 守りたい性質 *)

TypeOK ==
    /\ app \in {"foreground", "background"}
    /\ screen \in {"terminal", "settings"}
    /\ phase \in Phases
    /\ pending \in BOOLEAN
    /\ stale \in 0..MaxStale
    /\ live \in BOOLEAN
    /\ alive \in BOOLEAN
    /\ zombie \in BOOLEAN
    /\ timer \in BOOLEAN
    /\ net \in {"up", "down"}
    /\ trust \in {"unknown", "known"}
    /\ serverKey \in {"same", "changed"}
    /\ auth \in {"ok", "bad"}

\* 1. 持ち主のいない接続を残さない
NoZombie == ~zombie

\* 2. アプリが「開いている」と思っているのは「接続中」のときだけ。
\*    実際に通じている接続は、必ずアプリが把握している
LiveIffConnected == (live <=> phase = "connected") /\ (alive => live)

\* 3. 結果待ちなのは「接続しています」と「指紋の確認待ち」のときだけ
PendingIffConnecting == pending <=> phase \in {"connecting", "awaitingTrust"}

\* 4. タイマーが動くのは、前面にいて「再試行待ち」のときだけ
TimerOnlyWhileWaiting == timer <=> (phase = "waiting" /\ app = "foreground")

\* 5. 設定画面を開いても、接続は切らない
SettingsKeepsConnection ==
    [][last' = "OpenSettings" => UNCHANGED <<phase, pending, live, alive, timer>>]_vars

\* 6. 登録と違う指紋の相手には、決してつながない。
\*    (つながったあとで登録を消すことはできるので、つながる瞬間について述べる)
ConnectedOnlyToTrustedKey ==
    [][(phase' = "connected" /\ phase # "connected")
          => (trust' = "known" /\ serverKey' = "same")]_vars

\* 7. 止まった状態から抜けるのは、利用者が何かしたときだけ (勝手に再試行しない)
StoppedNeedsUser ==
    [][(phase = "stopped" /\ phase' # "stopped")
          => last' \in {"RetryNow", "SettingsDone", "Foreground"}]_vars

\* 8. 背面にいる間は、新しい試行を始めない
NoStartInBackground ==
    [][(phase' = "connecting" /\ phase \notin {"connecting", "awaitingTrust"})
          => app' = "foreground"]_vars

\* 9. 端末画面を開いたまま回線が戻れば、いずれ落ち着く
\*    (本当につながる、利用者の判断待ちになる、理由つきで止まる、のどれか)。
\*    切れた接続を「接続中」と表示したまま固まらない
Settled ==
    \/ phase = "connected" /\ alive
    \/ phase \in {"awaitingTrust", "stopped"}
Recovers == (<>[](Visible /\ net = "up")) => []<>Settled

=============================================================================
