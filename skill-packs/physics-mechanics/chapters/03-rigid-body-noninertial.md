# 刚体转动与非惯性系

## 惯量张量与主轴

以质心或刚体上的固定支点为原点。把各质元的转动速度 $\boldsymbol\omega\times\mathbf r$ 代入角动量，得
$$I_{ij}=\int(r^2\delta_{ij}-x_ix_j)\,dm,\qquad \mathbf L=I\boldsymbol\omega,\qquad T_{\rm rot}=\tfrac12\boldsymbol\omega\cdot I\boldsymbol\omega.$$
实对称张量 $I$ 可沿三条正交主轴对角化。绕主轴转动时角动量与角速度平行，一般情形则有夹角。

把过质心的轴平移垂直距离 $d$，展开距离平方，交叉项因质心定义而消失，得到平行轴定理 $I'=I_{\rm cm}+Md^2$。均匀细杆长 $l$，垂直于杆的转轴从中点移到端点，惯量从 $Ml^2/12$ 变为 $Ml^2/3$。

## 随体轴上的欧拉方程

对任一矢量 $\mathbf A$，惯性系导数等于随体系导数加 $\boldsymbol\omega\times\mathbf A$。选随体主轴，主惯量保持不变，故
$$I_1\dot\omega_1+(I_3-I_2)\omega_2\omega_3=\tau_1.$$
轮换下标得另两式。无外力矩且 $I_1<I_2<I_3$ 时，在 $\omega_2=\Omega$ 附近线性化得
$$\ddot\omega_1=\frac{(I_3-I_2)(I_2-I_1)}{I_1I_3}\Omega^2\omega_1.$$
扰动有指数增长项，绕中间主轴的转动不稳定。此时空间中的角动量仍守恒。

## 纯滚动与静摩擦

圆柱沿固定斜面从静止滚下，接触点瞬时速度为零，故 $v_{\rm cm}=R\omega$。取沿坡向下为正，静摩擦力大小为 $f$，则 $Ma=Mg\sin\theta-f$，$fR=I_{\rm cm}a/R$。实心均匀圆柱有 $I_{\rm cm}=MR^2/2$，故 $a=2g\sin\theta/3$。由 $f\le\mu_sMg\cos\theta$ 得纯滚动要求 $\tan\theta\le3\mu_s$。

## 转动参考系

设系原点加速度为 $\mathbf a_O$，转速为 $\boldsymbol\Omega$。对位置矢量连续两次求导，转动系中有
$$m\mathbf a'=\mathbf F-m\mathbf a_O-2m\boldsymbol\Omega\times\mathbf v'-m\boldsymbol\Omega\times(\boldsymbol\Omega\times\mathbf r')-m\dot{\boldsymbol\Omega}\times\mathbf r'.$$
科里奥利力垂直于相对速度，在该系中不做功。离心力指向远离转轴的方向，即使物体相对转台静止也存在。末项只在转速矢量变化时出现。
