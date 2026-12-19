# 振动、中心力与散射

## 自由振动与受迫共振

在稳定平衡点附近取位移 $x$，若 $V''(0)=k>0$，保留二次项得简谐运动 $x=A\cos(\omega_0t+\phi)$，$\omega_0=\sqrt{k/m}$。加入黏滞阻力和周期外力，
$$\ddot x+2\gamma\dot x+\omega_0^2x=(F_0/m)\cos\omega t.$$
自由解的指数为 $-\gamma\pm\sqrt{\gamma^2-\omega_0^2}$。欠阻尼时包络按 $e^{-\gamma t}$ 衰减，临界阻尼时解为 $(a+bt)e^{-\gamma t}$，过阻尼时为两个衰减指数之和。

取 $\gamma>0$，暂态消失后的位移振幅为
$$A(\omega)=\frac{F_0/m}{\sqrt{(\omega_0^2-\omega^2)^2+4\gamma^2\omega^2}}.$$
分母取极小得位移共振频率 $\sqrt{\omega_0^2-2\gamma^2}$，只有根号内为正才有非零频率峰。平均吸收功率正比于 $\omega^2A^2$，峰值在 $\omega_0$。

## 两体问题与开普勒定律

分离质心运动后，约化质量 $\mu=m_1m_2/(m_1+m_2)$ 的相对运动在固定平面内。角动量大小 $\ell=\mu r^2\dot\theta>0$ 守恒，故面积速度为 $\ell/(2\mu)$。径向能量方程为
$$E=\tfrac12\mu\dot r^2+V_{\rm eff}(r),\qquad V_{\rm eff}=V(r)+\frac{\ell^2}{2\mu r^2}.$$
能量线与有效势的交点给出转向半径。在极小点 $r_0$ 附近，径向小振动满足 $\omega_r^2=V_{\rm eff}''(r_0)/\mu$。

令 $u=1/r$，用 $\dot r=-\ell u'/\mu$ 消去时间，撇号表示对极角求导。比耐方程为
$$u''+u=-\frac{\mu F_r(1/u)}{\ell^2u^2}.$$
引力势 $V=-\kappa/r$ 给出 $r=\ell^2/[\mu\kappa(1+e\cos\theta)]$。束缚轨道是以力心为一焦点的椭圆，等时扫过等面积。椭圆面积除以面积速度得周期 $P^2=4\pi^2\mu a^3/\kappa$，其中 $a$ 是半长轴。这三条即开普勒定律。

## 卢瑟福散射

对排斥势 $+\kappa/r$，质心系入射能量为 $E$。双曲线的渐近方向给出瞄准距离 $b=(\kappa/2E)\cot(\chi/2)$，$\chi$ 为散射角。入射圆环面积除以散射立体角得
$$\frac{d\sigma}{d\Omega}=\frac{b}{\sin\chi}\left|\frac{db}{d\chi}\right|=\left(\frac{\kappa}{4E}\right)^2\frac{1}{\sin^4(\chi/2)}.$$
正碰时 $b=0$，粒子原路返回。固定角度下入射能量加倍，微分截面降为四分之一。
