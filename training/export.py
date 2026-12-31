"""runs/finder.pt and runs/reader.pt to public/card-reader/*.onnx"""
import os
import torch
from models import READ_H, READ_W, Finder, Reader, export
for name, net, shape, batch in (("finder", Finder(), (1, 3, 512, 384), False), ("reader", Reader(), (2, 3, READ_H, READ_W), True)):
    if os.path.exists(f"runs/{name}.pt"):
        net.load_state_dict(torch.load(f"runs/{name}.pt", map_location="cpu"))
    else:
        print(name, "is untrained")
    p = f"../public/card-reader/{name}.onnx"
    export(net, shape, p, batch)
    print(p, os.path.getsize(p) // 1024, "KB")
