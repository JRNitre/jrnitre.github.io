---
icon: lucide/book
---

# 3D 节点基础

## 空间标记

### Marker3D

[`Marker3D`](https://docs.godotengine.org/en/stable/classes/class_marker3d.html) 继承自 `Node3D < Node < Object`，保存位置、旋转和缩放信息，并在编辑器中显示十字标记，方便定位空间参考点；常见用法可以将其作为玩家出生点、枪口等标记点。其会跟随父节点变换。

#### 属性

```
float gizmo_extents = 0.25;
```

用于配置出现在编辑器中的小工具十字的大小。

#### 坐标与变换

| 属性 | 含义 | 使用场景 |
| --- | --- | --- |
| `position` | 相对于父节点的位置 | 调整局部挂接点 |
| `global_position` | 世界坐标中的位置 | 跨父节点传递位置 |
| `global_transform` | 世界空间中的完整变换 | 同时复制位置、朝向与缩放 |
| `gizmo_extents` | 编辑器中十字标记的大小 | 调整标记的显示尺寸 |

## 碰撞形状

### CollisionShape3D

[`CollisionShape3D`](https://docs.godotengine.org/en/stable/classes/class_collisionshape3d.html) 继承自 `Node3D < Node < Object` 通过 `shape` 属性引用一个 `Shape3D` 资源。创建节点后，需要在检查器的 **Shape** 属性中选择形状，并设置尺寸。

| 形状资源 | 常见用途 |
| --- | --- |
| `BoxShape3D` | 箱子、墙体、矩形区域 |
| `SphereShape3D` | 球体、球形检测区域 |
| `CapsuleShape3D` | 角色(胶囊)碰撞体 |

`shape` 是资源属性。模型提供外观，碰撞形状提供物理边界，通常可以用较简单的形状近似模型。

#### 属性

```
Color debug_color = Color(0, 0, 0, 0); // 碰撞形状的颜色
 - void set_debug_color(value: Color);
 - Color get_debug_color();
```

```
bool debug_fill = true; // 若为 TRUE 则会为碰撞填充颜色显示
 - void set_enable_debug_fill(value: boll);
 - bool get_enable_fill();
```

```
bool disabled = truel; // 若为 TRUE 禁用碰撞
 - void set_disabled(value: bool); // 这个属性需使用这个方法修改
 - bool is_disabled();
```

```
Shape3D shape; // 该碰撞拥有的实际形状
 - void set_shape(value: Shape3D);
- Shape3D get_shape();
```

#### 方法

```
void make_convex_from_siblings();
```

将碰撞形状设置为其所有凸面 [`MeshInstance3D`]() 同级集合体相加。

### CollisionPolygon3D

[`CollisionPolygon3D`](https://docs.godotengine.org/en/stable/classes/class_collisionpolygon3d.html) 在局部 XY 平面上定义二维多边形轮廓，再沿垂直于该平面的方向扩展成具有厚度的三维棱柱。

| 属性 | 含义 |
| --- | --- |
| `polygon` | 轮廓顶点，类型为 `PackedVector2Array`，支持凹、凸多边形 |
| `depth` | 控制垂直于轮廓平面的厚度 |

适合轮廓不规则、厚度一致的平台或检测区域。制作水平平台时，需要根据局部 XY 平面的方向旋转节点。

TODO：待编辑

