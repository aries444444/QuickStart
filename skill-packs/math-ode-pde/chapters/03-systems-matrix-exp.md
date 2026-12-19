# 线性方程组与矩阵指数

## 基本矩阵

设 $A(t)$ 为区间 $I$ 上连续的 $n$ 阶矩阵。把 $x'=A(t)x$ 的 $n$ 个解排成列得 $\Phi' =A\Phi$。若 $\Phi(t_0)$ 可逆，则所有时刻都可逆。否则某个非零常向量 $c$ 使 $\Phi(t_1)c=0$，由唯一性这个解恒为零，与初值矛盾。此时称 $\Phi$ 为基本矩阵。

初值 $x(s)=v$ 对应 $x(t)=U(t,s)v$，其中 $U(t,s)=\Phi(t)\Phi(s)^{-1}$。任意另一基本矩阵都为 $\Phi C$，常数可逆矩阵 $C$ 由一点的取值确定。故 $U$ 与选基无关，且 $U(t,s)U(s,r)=U(t,r)$。例如 $y''+py'+qy=0$ 取 $x=(y,y')^\top$ 得 $A=\begin{pmatrix}0&1\\-q&-p\end{pmatrix}$。

## 常矩阵的指数

对常矩阵 $A$，级数 $e^{At}=\sum_{k\ge0}t^k A^k/k!$ 在有界时间段上由标量指数级数控制，逐项求导得 $(e^{At})'=Ae^{At}$，且初值为 $I$。由唯一性 $e^{At}e^{As}=e^{A(t+s)}$，故 $U(t,s)=e^{A(t-s)}$。

若 $A=P\Lambda P^{-1}$ 可对角化，则 $e^{At}=P\operatorname{diag}(e^{\lambda_jt})P^{-1}$。一般对每个若尔当块 $J=\lambda I+N$，因 $N^m=0$ 且两项交换，
$$e^{Jt}=e^{\lambda t}\left(I+tN+\cdots+\frac{t^{m-1}N^{m-1}}{(m-1)!}\right).$$
例如 $A=\begin{pmatrix}-1&1\\0&-1\end{pmatrix}$，初值 $(0,1)^\top$ 给出 $e^{-t}(t,1)^\top$。只写两个常数倍的 $e^{-t}$ 会漏掉第一分量中的 $t$。

## 常数变易

若 $b$ 连续，对 $x'=A(t)x+b(t)$ 令 $x=\Phi c(t)$，消去齐次项得 $c'=\Phi^{-1}b$。于是
$$x(t)=U(t,s)v+\int_s^t U(t,\tau)b(\tau)\,d\tau.$$
对上例取零初值、$s=0,b=(0,1)^\top$。积分核给出 $e^{-u}(u,1)^\top$，其中 $u=t-\tau$。积分得 $x_1=1-(1+t)e^{-t},x_2=1-e^{-t}$，两分量均趋于 1，符合 $Ax+b=0$。

变系数时一般不能写 $U(t,s)=\exp(\int_s^t A)$。令 $B=\int_s^t A$，求导 $B^2$ 得 $AB+BA$，未必为 $2AB$。若各时刻的矩阵两两交换，就可直接由级数求导验证该式。
