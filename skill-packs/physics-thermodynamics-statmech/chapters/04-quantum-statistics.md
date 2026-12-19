# 量子统计、简并气体与黑体辐射

## 单粒子态的占据数

令 $x=e^{-\beta(\epsilon-\mu)}$。对能量为 $\epsilon$ 的一个单粒子态，玻色子可占据任意非负整数个，巨配分函数为 $\sum_{n\ge0}x^n=1/(1-x)$，要求 $x<1$。费米子只允许零个或一个，故为 $1+x$。用 $x\partial_x\ln\Xi_{\epsilon}$ 求平均占据数，得到
$$\bar n_{\rm BE}=\frac1{e^{\beta(\epsilon-\mu)}-1},\qquad \bar n_{\rm FD}=\frac1{e^{\beta(\epsilon-\mu)}+1}.$$
两式分别是玻色爱因斯坦分布和费米狄拉克分布。若 $x\ll1$，两者都趋于麦克斯韦玻尔兹曼分布 $\bar n_{\rm MB}=x$。简并度为 $g$ 的能级包含 $g$ 个态，整级的平均粒子数为 $g\bar n$。

## 费米球与简并压

三维自由、自旋二分之一的非相对论费米气体在零温下从低到高填满动量球。每个波矢有两个自旋态，数密度 $n=2(4\pi k_F^3/3)/(2\pi)^3$，故
$$k_F=(3\pi^2n)^{1/3},\qquad E_F=\frac{\hbar^2 k_F^2}{2m},\qquad \mu(0)=E_F.$$
按态密度 $g(\epsilon)\propto\sqrt\epsilon$ 积分至 $E_F$，得 $U=3NE_F/5$。固定 $N$ 时 $U\propto V^{-2/3}$，故 $p=-\partial_V U=2nE_F/5$。即使温度为零，压缩气体仍需做功。

## 普朗克谱

黑体空腔壁能吸收和发射光子，平衡光子数不固定，$\mu=0$。每体积每单位频率的模式数为 $8\pi\nu^2/c^3$，已含两种偏振。乘以每个模式的平均热能得
$$u_\nu(T)=\frac{8\pi h\nu^3}{c^3}\frac1{e^{h\nu/(k_BT)}-1}.$$
低频时 $u_\nu\sim8\pi\nu^2k_BT/c^3$，高频端指数衰减。改用波长时须乘雅可比因子 $|d\nu/d\lambda|=c/\lambda^2$，两个谱的峰值位置不能直接按倒数换算。

## 玻色爱因斯坦凝聚

三维均匀理想玻色气体取单一自旋态，基态能量为零，热波长 $\lambda_T=h/\sqrt{2\pi mk_BT}$。当 $\mu$ 从负侧趋于零时，激发态最多容纳的数密度为 $\zeta(3/2)/\lambda_T^3$。固定总密度后，多出的粒子进入基态，
$$T_c=\frac{2\pi\hbar^2}{mk_B}\left[\frac{n}{\zeta(3/2)}\right]^{2/3},\qquad \frac{N_0}{N}=1-\left(\frac{T}{T_c}\right)^{3/2}\quad(T<T_c).$$
用连续态密度积分前须单列基态。基态只有一个，粒子数却可与系统体积同阶。
