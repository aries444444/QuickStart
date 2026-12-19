# 角动量、自旋与氢原子

## 轨道角动量与球谐函数

由 $\mathbf L=\mathbf r\times\mathbf p$ 得 $[L_x,L_y]=i\hbar L_z$ 及循环各式。$L^2$ 与各分量对易，通常选 $L^2,L_z$ 的共同本征函数球谐函数 $Y_l^m(\theta,\phi)$，
$$L^2Y_l^m=\hbar^2l(l+1)Y_l^m,\qquad L_zY_l^m=m\hbar Y_l^m.$$
单值性与两极的正则条件给出 $l=0,1,\ldots$，$m=-l,\ldots,l$。$L_z=-i\hbar\partial_\phi$ 决定方位角因子 $e^{im\phi}$。固定 $l$ 时有 $2l+1$ 个态。$Y_0^0=1/\sqrt{4\pi}$，其概率密度与方向无关。

## 自旋二分之一

自旋是内禀角动量。取 $S_z$ 本征基，$S_i=\hbar\sigma_i/2$，泡利矩阵为
$$\sigma_x=\begin{pmatrix}0&1\\1&0\end{pmatrix},\quad \sigma_y=\begin{pmatrix}0&-i\\i&0\end{pmatrix},\quad \sigma_z=\begin{pmatrix}1&0\\0&-1\end{pmatrix}.$$
任意单位方向 $\hat{\mathbf n}$ 上的自旋分量只有 $\pm\hbar/2$ 两个本征值。沿 $z$ 正向制备，沿与它夹角为 $\theta$ 的方向测量，由投影算符 $(1+\hat{\mathbf n}\cdot\boldsymbol\sigma)/2$ 得正结果概率 $\cos^2(\theta/2)$。

## 角动量耦合

令 $\mathbf J=\mathbf J_1+\mathbf J_2$。允许的 $j$ 从 $|j_1-j_2|$ 到 $j_1+j_2$，步长为 1，且 $M=m_1+m_2$。克莱布施戈登系数 $\langle j_1m_1,j_2m_2|jM\rangle$ 给出耦合基在直积基中的展开系数。

两个自旋二分之一从 $|1,1\rangle=|\uparrow\uparrow\rangle$ 出发，用 $J_-=J_{1-}+J_{2-}$ 降一次，再取正交组合，
$$|1,0\rangle=\frac{|\uparrow\downarrow\rangle+|\downarrow\uparrow\rangle}{\sqrt2},\qquad |0,0\rangle=\frac{|\uparrow\downarrow\rangle-|\downarrow\uparrow\rangle}{\sqrt2}.$$
两态的 $J_z$ 都为零，$J^2$ 本征值却分别为 $2\hbar^2$ 和零。三重态与单重态合计四维，和直积空间维数相同。

## 氢原子能级

取电子与质子的约化质量 $\mu$，令 $\kappa=e^2/(4\pi\varepsilon_0)$。分离角变量，记 $u=rR_{nl}$，径向方程为
$$-\frac{\hbar^2}{2\mu}u''+\left[\frac{\hbar^2l(l+1)}{2\mu r^2}-\frac{\kappa}{r}\right]u=Eu.$$
束缚态满足 $u(0)=0$ 且远处衰减。径向级数截断给出 $n=n_r+l+1$，其中 $n_r$ 为径向节点数，$E_n=-\mu\kappa^2/(2\hbar^2n^2)$。忽略自旋及精细结构等修正，简并度 $\sum_{l=0}^{n-1}(2l+1)=n^2$。计入电子自旋则为 $2n^2$，例如第二能层有 8 个态。
