package com.grandline.interfaces;

/**
 * Capability interface for any entity or vessel that moves in 3D Grand Line space.
 */
public interface Movable {
    void move(double dx, double dy, double dz);
    double getX();
    double getY();
    double getZ();
}
