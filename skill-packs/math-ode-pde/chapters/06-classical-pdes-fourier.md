# 特征线、傅里叶级数与三类方程

## 特征线与分类

对 $a(x,y,u)u_x+b(x,y,u)u_y=c(x,y,u)$，沿特征线 $x'=a,y'=b$ 有 $u'=c$。若系数与初值光滑，初始曲线 $(x_0(s),y_0(s))$ 上 $x_0'b-y_0'a\ne0$，则由逆函数定理可从曲线参数和行进时间局部解出 $x,y$ 所对应的参数。例如 $u_t+vu_x=0$（$v$ 为常数）沿 $x-vt$ 不变的直线取常值，故 $u(x,t)=f(x-vt)$。若改在一条特征线上给非恒定初值便无解。

二阶主部 $Au_{xx}+2Bu_{xy}+Cu_{yy}$ 在系数不全为零的点按 $B^2-AC$ 的正、零、负分为双曲、抛物、椭圆型。因特征方向满足 $A(dy)^2-2B\,dx\,dy+C(dx)^2=0$，实方向分别有两条、一条、零条。混合项系数须先除以 2。

## 正交展开与分离变量

在 $0<x<L$ 取两端零值。令 $u=XT$，空间问题 $-X''=\lambda X,X(0)=X(L)=0$ 只有 $\lambda=k_n^2,k_n=n\pi/L,n\ge1$ 有非零解。记 $S_n(x)=\sin(k_nx)$，由积化和差得 $\int_0^L S_mS_n\,dx=(L/2)\delta_{mn}$。故初值 $f$ 的系数为 $f_n=(2/L)\int_0^L fS_n\,dx$。这对应奇延拓的傅里叶级数，分段 $C^1$ 时在跳点收敛到左右极限均值。偶延拓则用余弦并保留常数项。一般 $2L$ 周期函数的展开为
$$\frac{a_0}{2}+\sum_{n\ge1}(a_n\cos k_nx+b_n\sin k_nx),\quad
(a_n,b_n)=\frac1L\int_{-L}^L f(x)(\cos k_nx,\sin k_nx)\,dx.$$

设 $\kappa,c>0$，$u(x,0)=f(x)$，波动方程另给 $u_t(x,0)=g(x)$。每个模态分别解 $T'=-\kappa k_n^2T$ 或 $T''=-c^2k_n^2T$，得到
$$u_t=\kappa u_{xx}:\quad u=\sum_{n\ge1} f_ne^{-\kappa k_n^2t}S_n,$$
$$u_{tt}=c^2u_{xx}:\quad u=\sum_{n\ge1}\left(f_n\cos(ck_nt)+\frac{g_n}{ck_n}\sin(ck_nt)\right)S_n.$$
例如 $f=S_2,g=0$，热方程振幅指数衰减，波方程振幅因子为 $\cos(2\pi ct/L)$。逐项验证经典解须有足够正则性，例如取光滑且支集在区间内部的初值。

## 整线波与调和函数

整线上 $f\in C^2,g\in C^1$ 时，换元 $\xi=x-ct,\eta=x+ct$ 得 $u_{\xi\eta}=0$。积分并代入初值得达朗贝尔公式
$$u(x,t)=\tfrac12[f(x-ct)+f(x+ct)]+\frac1{2c}\int_{x-ct}^{x+ct}g(s)\,ds.$$

矩形 $(0,L)\times(0,H)$ 上 $\Delta u=0$，顶边给光滑函数 $f$ 且两端为零，其余三边为零。由 $Y''=k_n^2Y,Y(0)=0$ 得 $u=\sum f_nS_n(x)\sinh(k_ny)/\sinh(k_nH)$。有界连通域内调和、闭包上连续的函数在边界取得最值。由平均值性质，内点取得最大值会迫使附近处处相等，再由连通性得常数。对两解之差及其相反数应用即得唯一性。
