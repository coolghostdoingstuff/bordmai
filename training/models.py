"""The two small nets. Both take uint8-range RGB as float 0..255, channels first."""
import torch
from torch import nn


def conv(i, o, k=3, s=1, g=1):
    return nn.Sequential(nn.Conv2d(i, o, k, s, k // 2, groups=g, bias=False), nn.BatchNorm2d(o), nn.ReLU(inplace=True))


class Res(nn.Module):
    """Depthwise 5x5 between two 1x1, residual when the shape stays."""

    def __init__(self, i, o, s=1, e=2):
        super().__init__()
        m = i * e
        self.body = nn.Sequential(conv(i, m, 1), conv(m, m, 5, s, m), nn.Conv2d(m, o, 1, bias=False), nn.BatchNorm2d(o))
        self.skip = s == 1 and i == o

    def forward(self, x):
        y = self.body(x)
        return x + y if self.skip else y


class Finder(nn.Module):
    """Finds corner marks of any card. Out, at a quarter of the input size:
    0 = mark centre (logit), 1-2 = centre offset in cells, 3-4 = direction the mark points up (cos, sin),
    5 = log of the mark height in input pixels / 32,
    6-13 = the four corners of its card, x and y from the cell centre in input pixels / 64, as seen from the mark:
    top left, top right, bottom right, bottom left."""

    def __init__(self, w=1.0):
        super().__init__()
        a, b, c, d = [int(round(v * w / 8) * 8) for v in (16, 24, 48, 80)]
        self.stem = conv(3, a, 3, 2)
        self.s4 = nn.Sequential(Res(a, b, 2), Res(b, b))
        self.s8 = nn.Sequential(Res(b, c, 2), Res(c, c), Res(c, c))
        self.s16 = nn.Sequential(Res(c, d, 2), Res(d, d), Res(d, d), Res(d, d))
        self.up16 = nn.Conv2d(d, c, 1)
        self.up8 = nn.Conv2d(c, b, 1)
        self.mix8 = Res(c, c)
        self.mix4 = Res(b, b)
        self.head = nn.Sequential(conv(b, b * 2, 3), nn.Conv2d(b * 2, 14, 1))
        nn.init.constant_(self.head[-1].bias, 0)
        self.head[-1].bias.data[0] = -4.6

    def forward(self, x):
        x = self.stem(x / 127.5 - 1)
        p4 = self.s4(x)
        p8 = self.s8(p4)
        p16 = self.s16(p8)
        up = lambda v: nn.functional.interpolate(v, scale_factor=2, mode="nearest")
        p8 = self.mix8(p8 + up(self.up16(p16)))
        p4 = self.mix4(p4 + up(self.up8(p8)))
        return self.head(p4)


class Reader(nn.Module):
    """Reads one upright crop: 14 ranks (A,2..10,J,Q,K, last = not a mark) and 4 suits (s,h,d,c), as logits."""

    def __init__(self):
        super().__init__()
        self.body = nn.Sequential(
            conv(3, 24, 3, 2), Res(24, 32), Res(32, 48, 2), Res(48, 48), Res(48, 80, 2), Res(80, 80), Res(80, 128, 2), Res(128, 128)
        )
        self.drop = nn.Dropout(0.2)
        # The crop has a fixed layout (rank above suit), so keep the rows apart instead of pooling everything.
        self.rank = nn.Linear(128 * 3, 14)
        self.suit = nn.Linear(128 * 3, 4)

    def forward(self, x):
        x = self.body(x / 127.5 - 1)  # n, 128, 5 rows, 3 columns
        x = x.mean(3)
        x = torch.cat([x[:, :, :2].mean(2), x[:, :, 2], x[:, :, 3:].mean(2)], 1)
        x = self.drop(x)
        return torch.cat([self.rank(x), self.suit(x)], 1)


FIND_W, FIND_H = 240, 320
READ_W, READ_H = 48, 80


def export(model, shape, path, batch=False):
    model = model.cpu().eval()
    dyn = {"x": {0: "n"}, "y": {0: "n"}} if batch else None
    torch.onnx.export(model, torch.zeros(shape), path, input_names=["x"], output_names=["y"], dynamic_axes=dyn, opset_version=17, dynamo=False)


if __name__ == "__main__":
    import os, sys
    out = sys.argv[1]
    for name, m, shape, b in [
        ("finder-240", Finder(), (1, 3, 320, 240), False),
        ("finder-336", Finder(), (1, 3, 448, 336), False),
        ("finder-384", Finder(), (1, 3, 512, 384), False),
        ("finder-240-w1.5", Finder(1.5), (1, 3, 320, 240), False),
        ("reader", Reader(), (6, 3, READ_H, READ_W), True),
    ]:
        p = f"{out}/{name}.onnx"
        export(m, shape, p, b)
        print(name, sum(v.numel() for v in m.parameters()), "params", os.path.getsize(p) // 1024, "KB")
