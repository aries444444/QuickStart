# 鞅、停时与收敛

## 已知信息与条件期望

滤过 $\mathcal F_0\subseteq\mathcal F_1\subseteq\cdots$ 是一列递增的事件族，每个都是 $\sigma$ 代数。自然滤过 $\mathcal F_n=\sigma(X_0,\ldots,X_n)$ 记录截至第 $n$ 步的观察结果。若 $M_n$ 对 $\mathcal F_n$ 可测，称过程 $M$ 适应这个滤过。

对可积随机变量 $Y$，$E(Y\mid\mathcal F_n)$ 是一个 $\mathcal F_n$ 可测的可积变量，它在任意 $A\in\mathcal F_n$ 上的积分与 $Y$ 相等。条件期望的等式均按几乎处处理解。若 $m\le n$，且 $Z$ 有界并对 $\mathcal F_n$ 可测，则

$$
E[E(Y\mid\mathcal F_n)\mid\mathcal F_m]=E(Y\mid\mathcal F_m),\qquad
E(ZY\mid\mathcal F_n)=Z E(Y\mid\mathcal F_n).
$$

第一式是塔式法则，在较小事件族的每个事件上用两次定义即可。第二式把已知量提出，先对示性函数用定义，再以简单函数逼近有界变量。

## 鞅、下鞅与上鞅

对适应且每一步都可积的过程 $M$，若 $E(M_{n+1}\mid\mathcal F_n)=M_n$，则称为鞅。将等号改成 $\ge$ 得下鞅，改成 $\le$ 得上鞅。由塔式法则，$M_n=E(Y\mid\mathcal F_n)$ 是鞅。由条件詹森不等式，鞅的绝对值是下鞅。

设 $\xi_k$ 独立且等概率取 $\pm1$，$S_0=0$，$S_n=\sum_{k=1}^n\xi_k$。相对于自然滤过，$S_n$ 是鞅。展开平方并利用下一步的条件均值为零，得到

$$
E(S_{n+1}^2\mid\mathcal F_n)=S_n^2+1.
$$

所以 $S_n^2$ 是下鞅，扣除累计的方差后，$S_n^2-n$ 是鞅。

## 哪些时刻可以停止

取值于非负整数及 $+\infty$ 的随机时刻 $T$ 若满足 $\{T\le n\}\in\mathcal F_n$，就叫停时。首次到达给定水平的时刻是停时。固定期限前最后一次到达该水平的时刻通常需要未来的信息。

对鞅 $M$，截停过程 $M_{T\wedge n}$ 仍是鞅，因为

$$
M_{T\wedge n}=M_0+\sum_{k=1}^n
\mathbf 1_{\{T\ge k\}}(M_k-M_{k-1}).
$$

是否计入第 $k$ 步在第 $k-1$ 步已经知道。逐项取期望就有 $E M_{T\wedge n}=E M_0$。可选停止定理给出若干足以推出 $E M_T=E M_0$ 的条件，满足以下任一种即可。

- $T$ 有确定的有限上界。
- $T$ 几乎必然有限，且 $\{M_{T\wedge n}:n\ge0\}$ 一致可积。
- $ET<\infty$，且存在常数 $C$ 使每步 $|M_k-M_{k-1}|\le C$。

第三种情形有可积上界 $|M_0|+CT$。第二种情形的一致可积要求 $\sup_n E[|M_{T\wedge n}|\mathbf 1_{\{|M_{T\wedge n}|>a\}}]\to0$ 当 $a\to\infty$，保证截停变量的尾部可以统一控制。

取 $T$ 为 $S_n$ 首次到达 1 的时刻。第一章已算出 $P(T<\infty)=1$ 且 $ET=\infty$。每个 $n$ 都有 $E S_{T\wedge n}=0$，极限却满足 $E S_T=1$。这些截停变量不一致可积。若改为碰到 $-a$ 或 1 就停，截停位置有界，设先到 1 的概率为 $p$，则 $p-a(1-p)=0$，重得 $p=a/(a+1)$。

## 杜布最大不等式与收敛定理

设 $Y_k$ 是非负下鞅，$Y_n^*=\max_{0\le k\le n}Y_k$。按首次达到 $\lambda>0$ 的时刻分组，对每组用 $E(Y_n\mid\mathcal F_k)\ge Y_k$，得

$$
\lambda P(Y_n^*\ge\lambda)
\le E[Y_n\mathbf 1_{\{Y_n^*\ge\lambda\}}]\le E Y_n.
$$

对 $p>1$ 且 $Y_n\in L^p$，杜布最大不等式还有 $\|Y_n^*\|_p\le p\|Y_n\|_p/(p-1)$。取 $Y_k=|S_k|$ 和 $p=2$，得 $E\max_{k\le n}|S_k|^2\le4n$。

杜布收敛定理指出，若下鞅满足 $\sup_n E|Y_n|<\infty$，则它几乎必然收敛到有限可积的极限。对非负上鞅取负号即可应用此结论。要保证鞅在 $L^1$ 中也收敛，可再要求一致可积。例如连续抛公平硬币，前 $n$ 次全为正面时取 $2^n$，否则取零。这是期望恒为 1 的非负鞅，却几乎必然最终为零，故没有 $L^1$ 收敛。
