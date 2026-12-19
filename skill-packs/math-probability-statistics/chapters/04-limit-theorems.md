# 大数定律与中心极限定理

## 无穷多次发生

事件 $A_n$ 无穷多次发生的集合为 $\limsup A_n=\bigcap_m\bigcup_{n\ge m}A_n$。博雷尔与康泰利第一引理说，若 $\sum P(A_n)<\infty$，则 $P(\limsup A_n)=0$。因尾并概率不超过尾和，无须独立。

第二引理说，若事件相互独立且概率和发散，则 $P(\limsup A_n)=1$。固定 $m$，由
$$P\left(\bigcap_{n=m}^N A_n^c\right)=\prod_{n=m}^N(1-P(A_n))\le\exp\left(-\sum_{n=m}^N P(A_n)\right)\to0$$
知从某项起都不发生的概率为零，再对 $m$ 取可数并。若 $A_n$ 全为同一概率为 $1/2$ 的事件，概率和仍发散，结论却不成立。

## 样本平均的极限

设 $X_i$ 独立同分布，$E|X_1|<\infty,\mu=EX_1,S_n=\sum_{i=1}^nX_i$。强大数定律给出 $\bar X_n=S_n/n\to\mu$ 几乎处处，弱大数定律给出依概率收敛。若另有有限方差 $\sigma^2$，直接用切比雪夫不等式得
$$P(|\bar X_n-\mu|>\varepsilon)\le\frac{\sigma^2}{n\varepsilon^2}.$$
$\sigma^2>0$ 时右端对 $n$ 不可求和，不能据此直接用第一引理。

有限方差时先设 $X_i\ge0$。沿 $n=k^2$ 上界可求和，对 $\varepsilon=1/j$ 逐个用第一引理，得平方子列几乎处处收敛。若 $k^2\le n<(k+1)^2$，则 $S_{k^2}/(k+1)^2\le S_n/n\le S_{(k+1)^2}/k^2$，两端同趋 $\mu$。一般有限方差变量拆成正负部分即可。

仅有一阶矩时取 $Y_i=X_i\mathbf1_{\{|X_i|\le i\}}$，因 $\sum_iP(X_i\ne Y_i)\le E|X_1|$，几乎处处只改动有限项。由 $x^2\sum_{i\ge\max(1,\lceil|x|\rceil)}i^{-2}\le2|x|$ 取期望得 $\sum_i\operatorname{Var}(Y_i)/i^2<\infty$。由独立级数的方差收敛准则，$\sum_i(Y_i-EY_i)/i$ 几乎处处收敛。再用克罗内克引理得中心化平均趋零，而 $EY_i\to\mu$，故原平均趋于 $\mu$。

## 标准化与函数变换

再设 $0<\sigma^2<\infty$。令 $Y=(X_1-\mu)/\sigma$，由零均值与单位二阶矩，特征函数满足 $\phi_Y(t)=1-t^2/2+o(t^2)$。独立性给出
$$\phi_{\sqrt n(\bar X_n-\mu)/\sigma}(t)=\phi_Y(t/\sqrt n)^n\to e^{-t^2/2}.$$
由特征函数连续性定理，标准化误差依分布趋于 $N(0,1)$，这就是中心极限定理。样本均值本身仍趋于常数。若样本来自标准柯西分布，样本均值的特征函数为 $(e^{-|t|/n})^n=e^{-|t|}$，分布对每个 $n$ 都不变。

斯卢茨基定理说 $U_n\to U$ 依分布、$V_n\to c$ 依概率且 $c$ 为常数时，和与积依分布趋于 $U+c,cU$，$c\ne0$ 时商同理，无须独立。由此可用相合的样本标准差代替 $\sigma$。若 $g$ 在 $\mu$ 可微，差商在零增量处补 $g'(\mu)$ 后依概率趋于该值，故
$$\sqrt n[g(\bar X_n)-g(\mu)]\xrightarrow{d}N(0,\sigma^2g'(\mu)^2).$$
这是德尔塔方法。若 $g'(\mu)=0$，右侧退化为零。例如 $\mu=0,g(x)=x^2$，改看 $n\bar X_n^2$，极限分布为 $\sigma^2\chi_1^2$。
