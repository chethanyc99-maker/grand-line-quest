package com.grandline.entities;

import com.grandline.interfaces.Movable;

/**
 * Abstract base class for all 3D world entities in Grand Line Quest.
 */
public abstract class Entity implements Movable {
    protected final String id;
    protected final String name;
    protected double x;
    protected double y;
    protected double z;

    protected Entity(String id, String name, double x, double y, double z) {
        this.id = id;
        this.name = name;
        this.x = x;
        this.y = y;
        this.z = z;
    }

    public String getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    @Override
    public void move(double dx, double dy, double dz) {
        this.x += dx;
        this.y += dy;
        this.z += dz;
    }

    @Override
    public double getX() { return x; }

    @Override
    public double getY() { return y; }

    @Override
    public double getZ() { return z; }

    public abstract void update(double dt);
}
