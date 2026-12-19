# 电介质、边界条件与静电能

## 极化与束缚电荷

极化强度 $\mathbf P$ 是单位体积的电偶极矩。将偶极势对源坐标积分分部，体内相邻偶极子的端电荷相消，留下束缚体电荷和面电荷
$$\rho_b=-\nabla\cdot\mathbf P,\qquad \sigma_b=\mathbf P\cdot\hat{\mathbf n}_{\rm out}.$$
均匀极化的圆柱若沿轴向极化，体内与侧面都没有束缚电荷，两端面分别为 $+P$ 和 $-P$。有限介质的体、面束缚电荷相加为零，可用散度定理核对。

把 $\rho=\rho_f+\rho_b$ 代入高斯定理，定义电位移
$$\mathbf D=\varepsilon_0\mathbf E+\mathbf P,\qquad \nabla\cdot\mathbf D=\rho_f,\qquad \oint\mathbf D\cdot d\mathbf S=Q_{f,\rm in}.$$
线性各向同性介质中 $\mathbf P=\varepsilon_0\chi_e\mathbf E$，故 $\mathbf D=\varepsilon\mathbf E$，$\varepsilon=\varepsilon_0(1+\chi_e)$。若介电常数随位置变化，求势时应保留 $\nabla\cdot(\varepsilon\nabla\phi)=-\rho_f$ 中的乘积。

## 界面上的法向与切向

取单位法向 $\hat{\mathbf n}$ 从介质 1 指向介质 2。用薄柱跨过界面，用窄矩形回路沿切线跨过界面，分别得
$$\hat{\mathbf n}\cdot(\mathbf D_2-\mathbf D_1)=\sigma_f,\qquad \hat{\mathbf n}\times(\mathbf E_2-\mathbf E_1)=0.$$
无自由面电荷时 $D_n$ 连续。若电场垂直界面，则 $\varepsilon_1E_{1n}=\varepsilon_2E_{2n}$，介电常数较大的一侧场较弱。普通带电面两侧电势连续，法向导数可以跳变。

## 两层介质的电容与能量

面积 $A$ 的平行板间沿法向依次填入厚 $d_1,d_2$ 的两层介质。忽略边缘效应，界面无自由电荷，两层均有 $D_n=Q/A$。两段电压相加得
$$U=\frac{Q}{A}\left(\frac{d_1}{\varepsilon_1}+\frac{d_2}{\varepsilon_2}\right),\qquad C=\frac{Q}{U}.$$
对固定几何形状的线性无损电容器，逐次充电做功 $\int_0^Q(q/C)\,dq$，得到
$$W=\frac{Q^2}{2C}=\frac12 CU^2=\frac12\int\mathbf E\cdot\mathbf D\,dV.$$
插入介质使电容加倍。断开电源时场能减半，接恒压电源时场能加倍。后一种情形求机械功还须计入电源输送的能量。
