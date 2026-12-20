# =========================================================
# 本番用の分析（R）
# 管理画面から書き出した縦長CSV（sns_ad_long_….csv）を読み込む
# 必要なパッケージ：install.packages(c("lme4", "survival", "afex", "emmeans"))
# =========================================================
library(lme4)
library(survival)
library(afex)
library(emmeans)

d <- read.csv(file.choose(), fileEncoding = "UTF-8-BOM")
d <- subset(d, status == "complete" & test_mode == 0 & simulated == 0)

d$performer <- factor(d$performer, levels = c("official", "ugc"))   # 基準：企業公式風
d$hook      <- factor(d$hook, levels = c("no", "yes"))              # 基準：フックなし
d$pid       <- factor(d$session_id)
d$position  <- factor(d$position)
contrasts(d$performer) <- contr.sum(2)
contrasts(d$hook)      <- contr.sum(2)

cat("参加者数:", nlevels(d$pid), "  試行数:", nrow(d), "\n")

# ---- 1. スキップの有無：ロジスティック混合モデル ----
# 人ごとの飛ばしやすさ（ランダム切片）と、通常投稿でのスキップ率を調整
m_skip <- glmer(skipped ~ performer * hook + baseline_skip_rate + position + (1 | pid),
                data = d, family = binomial, control = glmerControl(optimizer = "bobyqa"))
summary(m_skip)
emmeans(m_skip, ~ performer * hook, type = "response")

# 3秒以内の離脱（H2）
m_early <- glmer(early_exit_3s ~ performer * hook + baseline_skip_rate + position + (1 | pid),
                 data = d, family = binomial, control = glmerControl(optimizer = "bobyqa"))
summary(m_early)

# ---- 2. 視聴時間：生存分析（Cox回帰） ----
# 「スキップ」をイベント、最後まで見た試行は15秒で打ち切り（censored）として扱う
m_cox <- coxph(Surv(watch_time_sec, skipped) ~ performer * hook + baseline_skip_rate + cluster(pid), data = d)
summary(m_cox)
plot(survfit(Surv(watch_time_sec, skipped) ~ performer + hook, data = d),
     col = c("gray40", "navy", "salmon", "orangered"), lwd = 2, xlab = "秒", ylab = "まだ見ている割合")
legend("bottomleft", legend = c("公式×なし", "公式×あり", "UGC×なし", "UGC×あり"),
       col = c("gray40", "navy", "salmon", "orangered"), lwd = 2, bty = "n")

# ---- 3. 主観評価：2×2反復測定分散分析 ----
for (dv in c("av_mean", "im_mean", "pi_mean", "im_friendly", "im_fluency")) {
  cat("\n=====", dv, "=====\n")
  a <- aov_ez("pid", dv, data = d, within = c("performer", "hook"))
  print(a)
  print(emmeans(a, ~ hook | performer))
}

# ---- 4. 購買意図：線形混合モデル（重回帰の代わり） ----
m_pi1 <- lmer(pi_mean ~ performer * hook + position + (1 | pid), data = d)
m_pi2 <- lmer(pi_mean ~ performer * hook + position + flavor_pref + av_mean + im_friendly + im_fluency + watch_time_sec + (1 | pid), data = d)
summary(m_pi1); summary(m_pi2)
anova(m_pi1, m_pi2)

# ---- 5. 感度分析 ----
# (a) 読み込み停止があった試行を除外  (b) 目的にはっきり気づいた人を除外  (c) 見た覚えのある試行だけで評価
d_a <- subset(d, stall_count == 0)
d_b <- subset(d, noticed != "はっきりそう思った")
d_c <- subset(d, recall == "はい")
summary(update(m_skip, data = d_a))
summary(update(m_skip, data = d_b))
summary(lmer(pi_mean ~ performer * hook + position + (1 | pid), data = d_c))
