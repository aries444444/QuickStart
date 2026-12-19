# 拉格朗日对偶与最优性条件

## 对偶下界

设原问题在共同定义域 $D$ 上最小化 $f_0(x)$，约束为 $f_i(x)\le0$ 和 $Ax=b$。对不等式取 $\lambda_i\ge0$，等式乘子 $\nu$ 不限符号。令
$$L(x,\lambda,\nu)=f_0(x)+\sum_i\lambda_i f_i(x)+\nu^T(Ax-b),\qquad g(\lambda,\nu)=\inf_{x\in D}L(x,\lambda,\nu).$$
取下确界时不再强加已写入 $L$ 的约束。固定 $x$ 时 $L$ 关于乘子仿射，逐点下确界 $g$ 为凹函数，可取 $-\infty$。对任意可行 $x$ 有 $g\le L\le f_0(x)$，故对偶最优值 $d^*=\sup_{\lambda\ge0,\nu}g(\lambda,\nu)\le p^*$。弱对偶不需要凸性，等号成立称为强对偶。

例如最小化 $\tfrac12x^2$ 且 $1-x\le0$。配方得
$$L=\tfrac12(x-\lambda)^2+\lambda-\tfrac12\lambda^2,\qquad g(\lambda)=\lambda-\tfrac12\lambda^2.$$
在 $\lambda=1$ 处对偶下界为 $1/2$，原可行点 $x=1$ 达到该值，故两者都最优。

## 严格可行性与对偶间隙

设各 $f_i$ 连同目标均凸，$p^*$ 有限。Slater 条件要求存在 $x\in\operatorname{ri}D$ 满足 $Ax=b$ 且每个 $f_i(x)<0$，其中相对内部在 $D$ 的仿射包中取。此时强对偶成立且对偶最优值取到。证明时考察由 $f_i(x)\le u_i,Ax-b=v,f_0(x)\le t$ 给出的所有 $(u,v,t)$。这是凸集。把 $v$ 限在 $A(\operatorname{aff}D)-b$ 内，在边界点 $(0,0,p^*)$ 作支撑超平面。沿 $u,t$ 的正方向可无限增大，故相应法向分量非负。若 $t$ 的系数为零，代入严格可行点知 $u$ 的系数全零。又因 $A(D)-b$ 含零点的相对邻域，$v$ 的系数也只能为零，矛盾。令 $t$ 的系数为 1 即得 $L(x,\lambda,\nu)\ge p^*$。

若无严格可行点，间隙可能为正。例如在 $y>0$ 上最小化 $e^{-x}$ 且 $x^2/y\le0$。约束函数是凸的，因为 $x^2/y=\sup_s(2sx-s^2y)$。可行性迫使 $x=0$，故 $p^*=1$。但对每个 $\lambda\ge0$，取 $x\to+\infty,y=x^3$ 得 $e^{-x}+\lambda x^2/y\to0$，故 $d^*=0$。

## KKT 条件

设各函数在开凸域 $D$ 上可微且凸。对 $x\in D$，原始可行、对偶可行、互补松弛和驻点条件合写为
$$Ax=b,\quad f_i(x)\le0,\quad \lambda_i\ge0,\quad \lambda_i f_i(x)=0,\quad \nabla f_0(x)+\sum_i\lambda_i\nabla f_i(x)+A^T\nu=0.$$
驻点使凸函数 $L$ 取全局最小值，互补松弛使 $L=f_0(x)$，故这些条件足以证明最优。若满足 Slater 条件且原问题有解，取最优乘子，则 $g\le L\le f_0$ 两端相等，逐项推出互补松弛与驻点，故条件也必要。

最小化 $x$ 且 $x^2\le0$ 时唯一解为 0，却没有乘子使 $1+2\lambda x=0$。对 $\lambda>0$ 有 $g=-1/(4\lambda)$，上确界为 0 但取不到。可见零间隙本身不保证存在最优乘子。
