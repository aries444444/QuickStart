# 随机变量、分布与条件期望

## 分布函数与常用分布

实随机变量 $X$ 是可测函数。分布函数 $F(x)=P(X\le x)$ 单调不减、右连续，在两端的极限分别为 0 和 1。$P(a<X\le b)=F(b)-F(a)$，跳跃大小 $F(x)-F(x-)=P(X=x)$。离散型的概率质量函数 $p(x)$ 给出各点概率，满足 $p(x)=F(x)-F(x-)$。绝对连续型有 $F(x)=\int_{-\infty}^x f(t)\,dt$，密度 $f$ 非负且积分为 1。密度可大于 1，如 $(0,1/2)$ 上的均匀密度为 2。

记 $q=1-p,0<p<1$。伯努利变量以概率 $p$ 取 1，否则取零。$n$ 个独立同分布伯努利变量之和服从二项分布，$P(X=k)=\binom nk p^kq^{n-k}$，均值 $np$，方差 $npq$。首次成功的试验次数满足 $P(T=k)=q^{k-1}p,k\ge1$，均值 $1/p$。泊松分布 $P(X=k)=e^{-\lambda}\lambda^k/k!,k\ge0$，均值与方差均为 $\lambda>0$。

指数分布密度为 $\lambda e^{-\lambda x},x>0$，其余为零，均值 $1/\lambda$，由尾概率 $e^{-\lambda x}$ 得 $P(X>s+t\mid X>s)=P(X>t)$（$s,t\ge0$）。标准正态 $Z$ 的密度为 $e^{-z^2/2}/\sqrt{2\pi}$，$\mu+\sigma Z$ 服从 $N(\mu,\sigma^2)$，其中 $\sigma>0$。

## 矩与变换

$E|X|<\infty$ 时，$EX$ 为 $\sum_x xp(x)$ 或 $\int xf(x)\,dx$。二阶矩有限时 $\operatorname{Var}X=EX^2-(EX)^2$，$\operatorname{Cov}(X,Y)=E(XY)-EX\,EY$。和的方差等于两方差之和再加两倍协方差。独立推出不相关，反之取 $X=Z,Y=Z^2$，由对称性协方差为零，$Y$ 却完全由 $X$ 决定。

矩母函数 $M(t)=Ee^{tX}$ 在零的邻域有限时决定分布，且 $M^{(k)}(0)=EX^k$。独立和的矩母函数相乘。例如二项分布有 $M(t)=(q+pe^t)^n$，求导得 $EX=np,EX^2=n(n-1)p^2+np$。特征函数 $\phi(t)=Ee^{itX}$ 总存在且唯一确定分布。密度 $1/[\pi(1+x^2)]$ 的柯西分布在任何 $t\ne0$ 处矩母函数均发散。

## 联合分布与塔式法则

离散时 $P(X=x,Y=y)$ 对 $y$ 求和得 $P(X=x)$，两者相除给出条件概率，要求分母为正。联合密度对 $y$ 积分得边缘密度 $f_X(x)$，在 $f_X(x)>0$ 处条件密度为 $f_{X,Y}(x,y)/f_X(x)$。例如三角形 $0<y<x<1$ 上联合密度为 2，得 $f_X(x)=2x$，给定 $X=x$ 时 $Y$ 在 $(0,x)$ 上均匀，故 $E(Y\mid X)=X/2$，再平均得 $EY=\int_0^1(x/2)2x\,dx=1/3$。

对可积 $Y$，$E(Y\mid\mathcal G)$ 是 $\mathcal G$ 可测、在每个 $G\in\mathcal G$ 上积分与 $Y$ 相同的可积变量，几乎处处唯一。若 $\mathcal H\subseteq\mathcal G$，在 $\mathcal H$ 的每个事件上连用两次定义，便得 $E[E(Y\mid\mathcal G)\mid\mathcal H]=E(Y\mid\mathcal H)$。
