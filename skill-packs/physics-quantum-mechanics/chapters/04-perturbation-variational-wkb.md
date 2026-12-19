# 微扰、变分与半经典近似

## 定态微扰与简并

设 $H=H_0+\lambda V$，记 $V_{mn}=\langle m|V|n\rangle$。将能量和态按 $\lambda$ 展开，对非简并能级，把一阶方程分别投影到原态和其余态上，得
$$E_n^{(1)}=V_{nn},\qquad |n^{(1)}\rangle=\sum_{m\ne n}\frac{V_{mn}|m\rangle}{E_n^{(0)}-E_m^{(0)}}.$$
再投影一次得 $E_n^{(2)}=\sum_{m\ne n}|V_{mn}|^2/(E_n^{(0)}-E_m^{(0)})$。基态二阶修正非正。若耦合与能隙相当，截断微扰级数就不可靠。

对简并子空间取投影 $P$，先在其中对角化 $PVP$，本征值给出一阶修正。忽略自旋时，沿 $z$ 方向弱磁场的轨道塞曼项为 $\mu_BBL_z/\hbar$，能移为 $m_l\mu_BB$。匀强电场下电子的斯塔克项为 $e\mathcal E z$，其中 $e>0$。氢原子基态因宇称而无一阶能移，第二能层的 $2s$ 与 $2p_0$ 却有非零耦合，会出现线性分裂。

## 变分上界

对任一允许的非零试探态，能量期望是各本征能量的加权平均，故
$$E_0\le\frac{\langle\psi|H|\psi\rangle}{\langle\psi|\psi\rangle}.$$
谐振子取 $\psi\propto e^{-ax^2/2}$，$a>0$，得 $E(a)=\hbar^2a/(4m)+m\omega^2/(4a)$。极小点 $a=m\omega/\hbar$ 给出精确基态能量，因为试探函数族已包含基态。

## WKB 连接与隧穿

令 $p=\sqrt{2m|E-V|}$。当 $\hbar|p'|\ll p^2$ 时，允许区的波函数振幅正比于 $1/\sqrt p$。简单转向点 $x_0$ 附近须用艾里函数连接。若左侧允许、右侧禁阻，衰减支对应
$$\frac{C}{\sqrt p}e^{-\int_{x_0}^x p\,dx/\hbar}\ \longleftrightarrow\ \frac{2C}{\sqrt p}\sin\left(\frac1\hbar\int_x^{x_0}p\,dx+\frac{\pi}{4}\right).$$
两个光滑转向点围成势阱时，$\int_{x_1}^{x_2}p\,dx\simeq(n+1/2)\pi\hbar$。若中间为厚势垒，透射率的主导指数为 $T\simeq\exp[-2\int_{x_1}^{x_2}p\,dx/\hbar]$。无限高硬壁要另用波函数为零的边界条件。

## 含时微扰与费米黄金规则

弱扰动 $W(t)$ 给出一阶跃迁振幅
$$c_f^{(1)}(t)=\frac1{i\hbar}\int_0^t\langle f|W(t')|i\rangle e^{i(E_f-E_i)t'/\hbar}\,dt'.$$
若吸收项为 $W_0e^{-i\omega t}$，末态近似连续且初态尚未明显耗尽，长时间积分在 $E_f=E_i+\hbar\omega$ 附近形成窄峰。对末态求和得到跃迁率 $\Gamma=(2\pi/\hbar)|\langle f|W_0|i\rangle|^2\rho(E_f)$，其中 $\rho$ 为每单位能量的末态数。
