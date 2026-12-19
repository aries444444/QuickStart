# 静电场、高斯定理与电势

## 对称性与通量

真空中取 $k_e=1/(4\pi\varepsilon_0)$。源电荷 $q$ 到场点的位移为 $\mathbf R$，库仑定律给出 $\mathbf E=k_eq\mathbf R/R^3$，试探电荷 $q_0$ 受力 $q_0\mathbf E$。点电荷的电场穿过任一包围它的闭合曲面，通量均为 $q/\varepsilon_0$。叠加各源的贡献得
$$\oint_{\partial V}\mathbf E\cdot d\mathbf S=\frac{Q_{\rm in}}{\varepsilon_0},\qquad \nabla\cdot\mathbf E=\frac{\rho}{\varepsilon_0}.$$
半径 $a$、总电荷 $Q$ 的均匀带电实心球，内部半径 $r$ 的高斯面包围 $Q(r/a)^3$，故 $E_r=k_eQr/a^3$。球外 $E_r=k_eQ/r^2$，两式在球面相接。若外加匀强场，通量不变，球面上的场强却不再处处相等。

## 电势与唯一性

静电场环量为零，$\phi_B-\phi_A=-\int_A^B\mathbf E\cdot d\mathbf l$。代入 $\mathbf E=-\nabla\phi$ 得泊松方程 $\nabla^2\phi=-\rho/\varepsilon_0$，无源处化为拉普拉斯方程。

给定区域内的电荷和整个边界的电势，解唯一。两解之差 $u$ 满足 $\nabla^2u=0$ 且边界上为零。积分分部得
$$\int_V|\nabla u|^2\,dV=\oint_{\partial V}u\,\partial_nu\,dS=0.$$
所以 $u$ 为常数，再由边界得零。若只给相容的法向导数，电势可差一个常数。

## 镜像法与远场

在接地平面 $z=0$ 上方高度 $a$ 放电荷 $q$。在 $z=-a$ 放镜像电荷 $-q$，平面上两势相消，无穷远处势趋零，故上半空间的解由唯一性保证。真电荷所受力为 $F_z=-k_eq^2/(4a^2)$。把力从无穷远积分到 $a$ 得势能 $-k_eq^2/(4a)$，恰为真电荷与镜像电荷相互作用能的一半。

对局域电荷分布，场点远于源区尺度时展开距离倒数，
$$\phi(\mathbf r)=k_e\left[\frac{Q}{r}+\frac{\mathbf p\cdot\hat{\mathbf r}}{r^2}+O(r^{-3})\right],\qquad \mathbf p=\int\mathbf r'\rho(\mathbf r')\,d^3r'.$$
单极项消失后先看偶极项。若分布又关于原点反演对称，偶极矩为零，下一项是四极项。
