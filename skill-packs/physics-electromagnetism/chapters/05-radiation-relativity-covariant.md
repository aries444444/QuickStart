# 辐射、界面反射与电磁场张量

## 推迟势与偶极辐射

取洛伦兹规范 $\nabla\cdot\mathbf A+c^{-2}\partial_t\phi=0$。真空中令 $R=|\mathbf r-\mathbf r'|$，$t_r=t-R/c$。无入射自由波时，波动方程的推迟解为
$$\phi=\frac{1}{4\pi\varepsilon_0}\int\frac{\rho(\mathbf r',t_r)}{R}\,d^3r',\qquad \mathbf A=\frac{\mu_0}{4\pi}\int\frac{\mathbf J(\mathbf r',t_r)}{R}\,d^3r'.$$
场点接收的是源在较早时刻发出的信号。由 $\mathbf E=-\nabla\phi-\partial_t\mathbf A$ 求场时，空间导数也要作用在 $t_r$ 上。

源区远小于波长、观测距离远大于波长时，电偶极辐射场按 $1/r$ 衰减。设 $\theta$ 为观测方向与推迟时刻 $\ddot{\mathbf p}$ 的夹角，单位立体角功率与总功率为
$$\frac{dP}{d\Omega}=\frac{|\ddot{\mathbf p}|^2\sin^2\theta}{16\pi^2\varepsilon_0c^3},\qquad P=\frac{|\ddot{\mathbf p}|^2}{6\pi\varepsilon_0c^3}.$$
轴向无辐射。对低速单电荷代入 $\ddot{\mathbf p}=q\mathbf a$ 即拉莫尔公式。若 $p=p_0\cos\omega t$，周期平均功率为 $p_0^2\omega^4/(12\pi\varepsilon_0c^3)$。

## 菲涅耳公式与布儒斯特角

两侧为透明、非磁性、各向同性介质，角度从法线量起。界面上相位匹配给出反射角等于入射角及折射定律 $n_1\sin\theta_i=n_2\sin\theta_t$。令 $c_i=\cos\theta_i,c_t=\cos\theta_t$。取共同的垂直入射面方向 $\hat{\mathbf s}$，各波取 $\hat{\mathbf p}=\hat{\mathbf s}\times\hat{\mathbf k}$。由切向场连续得电场振幅反射系数
$$r_s=\frac{n_1c_i-n_2c_t}{n_1c_i+n_2c_t},\qquad r_p=\frac{n_2c_i-n_1c_t}{n_2c_i+n_1c_t}.$$
透射系数 $t_s=1+r_s$，$t_p=(n_1/n_2)(1+r_p)$。有传播透射波时，能量反射率 $R=|r|^2$，透射率 $T=n_2c_t|t|^2/(n_1c_i)$，满足 $R+T=1$。令 $r_p=0$ 得 $\tan\theta_B=n_2/n_1$。空气正入射到折射率 1.5 的玻璃，两种偏振的反射率均为 4%。

## 狭义相对论中的场

取 $x^\mu=(ct,x,y,z)$，度规为 $\operatorname{diag}(1,-1,-1,-1)$，四维势为 $A^\mu=(\phi/c,\mathbf A)$。电磁场张量
$$F^{\mu\nu}=\partial^\mu A^\nu-\partial^\nu A^\mu,\qquad F^{0i}=-E_i/c,\qquad F^{ij}=-\epsilon^{ijk}B_k.$$
这里 $\epsilon^{123}=1$，重复指标求和。令 $J^\mu=(c\rho,\mathbf J)$，则 $\partial_\mu F^{\mu\nu}=\mu_0J^\nu$。取 $\nu=0$ 即恢复高斯定理，可据此检查符号。

沿 $x$ 轴以速度 $v$ 运动的惯性系满足 $x'=\gamma(x-vt)$、$t'=\gamma(t-vx/c^2)$，其中 $\gamma=(1-v^2/c^2)^{-1/2}$。由 $F'=\Lambda F\Lambda^{\mathsf T}$ 得 $E'_y=\gamma(E_y-vB_z)$，$B'_z=\gamma(B_z-vE_y/c^2)$。在一个系中只有横向电场，换系后一般还会测到磁场。
