# CPU-only two-link cutout rig. Source polygons and pivots use the coordinates
# of public/compare/north-v3/*.png, before scaling to the common boot anchor.
# Run in pwsh from any directory. -Preview writes a contact sheet to stdout.
param([switch]$Preview)
Add-Type -AssemblyName System.Drawing
$source = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

public sealed class ExtraInfected {
    const int N=4, Size=256;
    readonly string root;
    Bitmap src;
    float scale, center;
    PointF hip;
    const double RAD=Math.PI/180;
    class Part {
        public Bitmap image;
        public int x,y;
        public PointF pivot;
    }
    Part head, body, arm, hand, rear, thigh, shin, other, boot;
    List<Part> parts=new List<Part>();

    // Assemble a local texture cut from the original alpha, padded for rotations.
    Part Cut(int x,int y,params int[] xy) {
        Point[] p=new Point[xy.Length/2];
        for(int i=0;i<p.Length;i++)p[i]=new Point(xy[i*2],xy[i*2+1]);
        using(var path=new GraphicsPath()){
            path.AddPolygon(p);
            var r=Rectangle.Ceiling(path.GetBounds());r.Inflate(2,2);
            var b=new Bitmap(r.Width,r.Height);
            using(var g=Graphics.FromImage(b)) {
                g.TranslateTransform(-r.X,-r.Y);
                g.SetClip(path);
                g.DrawImageUnscaled(src,0,0);
            }
            var a=new Part{image=b,x=r.X,y=r.Y,pivot=new PointF(x,y)};
            parts.Add(a);return a;
        }
    }
    // The folds of the coat continue behind the foreground sleeve. Reuse a
    // narrow patch of its existing weave so articulation never reveals sky.
    void Lining(Part a, Rectangle sample, params int[] xy) {
        Point[] p=new Point[xy.Length/2];
        for(int i=0;i<p.Length;i++)p[i]=new Point(xy[i*2],xy[i*2+1]);
        using(var g=Graphics.FromImage(a.image))
        using(var path=new GraphicsPath()){
            g.TranslateTransform(-a.x,-a.y);path.AddPolygon(p);
            g.SetClip(path);g.InterpolationMode=InterpolationMode.NearestNeighbor;
            g.DrawImage(src,Rectangle.Ceiling(path.GetBounds()),sample,GraphicsUnit.Pixel);
        }
    }
    void Rig(string kind) {
        src=new Bitmap(Path.Combine(root,"public/compare/north-v3",kind=="mask"?"pair.png":"z2.png"));
        if(kind=="miner") {
            center=823; scale=197f/748;hip=new PointF(801,631);
            head=Cut(835,388, 640,65,1100,65,1100,472,904,463,841,426,786,402,746,365,681,344,641,331);
            body=Cut(801,631, 642,395,689,368,757,348,804,384,865,403,929,448,911,506,899,540,895,603,930,673,844,679,798,712,735,729,652,710,665,590,660,484);
            Lining(body,new Rectangle(841,552,28,41), 681,434,754,471,759,563,831,580,812,636,709,681,666,616);
            rear=Cut(887,514, 878,519,925,512,985,444,1100,446,1100,636,949,633,899,601,885,587);
            arm=Cut(715,452, 638,410,690,403,743,425,767,457,749,514,695,572,608,563,606,468);
            hand=Cut(678,518, 611,501,684,472,740,506,755,554,832,565,847,659,758,674,675,638,603,600);
            thigh=Cut(753,652, 650,712,741,656,786,639,816,693,787,760,729,784,646,768);
            shin=Cut(711,746, 642,739,724,725,783,753,778,784,809,809,805,860,633,860);
            other=Cut(861,646, 804,648,878,609,950,667,937,752,899,781,807,766,823,705);
            boot=Cut(865,750, 798,755,915,728,958,785,963,860,799,860);
        } else if(kind=="blackice") {
            center=1376;scale=197.5f/725;hip=new PointF(1360,659);
            head=Cut(1507,413, 1360,278,1397,60,1740,60,1740,482,1592,479,1543,438,1485,380,1442,319);
            body=Cut(1360,659, 1153,145,1362,149,1405,222,1410,268,1473,306,1549,377,1581,455,1548,517,1502,580,1496,632,1415,656,1396,723,1292,703,1174,762,1150,553);
            Lining(body,new Rectangle(1432,542,25,32), 1284,496,1354,477,1401,539,1466,562,1461,631,1361,684,1309,654);
            rear=Cut(1540,529, 1512,535,1557,494,1708,469,1751,574,1733,711,1565,693,1527,627,1496,594);
            arm=Cut(1361,477, 1302,470,1343,417,1400,414,1450,472,1415,556,1382,602,1297,624,1272,603,1275,522);
            hand=Cut(1347,592, 1302,615,1369,541,1422,554,1450,590,1425,611,1470,625,1554,656,1560,740,1514,772,1451,744,1404,709,1384,666,1321,667);
            thigh=Cut(1318,682, 1255,690,1321,655,1364,686,1373,773,1240,774);
            shin=Cut(1304,754, 1234,747,1356,740,1381,800,1378,862,1224,861);
            other=Cut(1436,675, 1386,688,1418,676,1493,704,1491,771,1398,784);
            boot=Cut(1433,756, 1386,741,1482,736,1539,810,1536,858,1378,859);
        } else {
            center=832;scale=197f/917;hip=new PointF(810,805);
            head=Cut(896,453, 738,151,1150,151,1143,546,925,541,845,470,765,424);
            body=Cut(810,805, 628,330,757,379,780,426,839,443,944,490,990,542,966,651,924,713,948,879,852,862,826,830,750,849,717,761,677,560,622,522);
            Lining(body,new Rectangle(800,635,11,32), 699,544,760,555,783,643,779,740,751,826,712,789);
            rear=Cut(945,669, 931,645,992,645,1067,701,1183,667,1195,828,939,815,920,747);
            arm=Cut(708,554, 635,491,678,491,724,501,781,548,780,616,749,621,744,685,647,686,628,644);
            hand=Cut(698,681, 622,638,699,626,745,643,746,715,756,814,755,870,695,892,644,879,621,792);
            thigh=Cut(771,849, 699,889,758,830,840,842,801,987,669,987);
            shin=Cut(743,968, 657,963,799,945,820,1032,810,1120,667,1124);
            other=Cut(873,842, 818,844,880,823,950,843,930,1008,804,987);
            boot=Cut(876,979, 816,949,929,957,967,1117,805,1118);
        }
    }
"@
$source += @"
    static PointF Rot(PointF target,PointF pivot,PointF p,float angle) {
        double c=Math.Cos(angle*RAD),s=Math.Sin(angle*RAD),x=p.X-pivot.X,y=p.Y-pivot.Y;
        return new PointF(target.X+(float)(x*c-y*s),target.Y+(float)(x*s+y*c));
    }
    void Place(Graphics g,Part a,PointF dest,float deg) {
        double rad=deg*RAD;
        float c=(float)Math.Cos(rad)*scale*N,s=(float)Math.Sin(rad)*scale*N;
        float x=a.x-a.pivot.X,y=a.y-a.pivot.Y;
        using(var m=new Matrix(c,s,-s,c,768+(dest.X-center)*scale*N+x*c-y*s,896+(dest.Y-hip.Y)*scale*N+x*s+y*c)){
            g.Transform=m;
            g.DrawImageUnscaled(a.image,0,0);
        }
    }
    // Each pair of joint angles is absolute; bend the lower leg independently
    // of the thigh, and carry the front claw around the elbow, not the neck.
    Bitmap Frame(int[] key) {
        int lean=key[0], look=key[1], front=key[2], claw=key[3], far=key[4];
        PointF origin=new PointF(hip.X+key[9]/scale,hip.Y);
        PointF Mount(Part a){return Rot(origin,hip,a.pivot,lean);}
        // Adduct both hips during the passing step to compensate for the spread in the source stance.
        float cross=(key.Length>10?key[10]:0)/scale;
        PointF nearHip=new PointF(thigh.pivot.X+origin.X-hip.X+cross,thigh.pivot.Y);
        PointF farHip=new PointF(other.pivot.X+origin.X-hip.X-cross,other.pivot.Y);
        using(var raw=new Bitmap(1536,1536)){
            using(var g=Graphics.FromImage(raw)){
                g.InterpolationMode=InterpolationMode.NearestNeighbor;
                g.PixelOffsetMode=PixelOffsetMode.Half;
                Place(g,rear,Mount(rear),far);
                Place(g,boot,Rot(farHip,other.pivot,boot.pivot,key[7]),key[8]);
                Place(g,other,farHip,key[7]);
                Place(g,shin,Rot(nearHip,thigh.pivot,shin.pivot,key[5]),key[6]);
                Place(g,thigh,nearHip,key[5]);
                Place(g,body,origin,lean);
                Place(g,head,Mount(head),look);
                Place(g,arm,Mount(arm),front);
                Place(g,hand,Rot(Mount(arm),arm.pivot,hand.pivot,front),claw);
            }
            return Pack(raw);
        }
    }
    Bitmap Pack(Bitmap raw) {
        using(var small=new Bitmap(raw.Width/N,raw.Height/N)){
            using(var g=Graphics.FromImage(small)){
                g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode=PixelOffsetMode.HighQuality;
                g.DrawImage(raw,0,0,small.Width,small.Height);
            }
            int w=small.Width,h=small.Height;
            var d=small.LockBits(new Rectangle(0,0,w,h),ImageLockMode.ReadWrite,PixelFormat.Format32bppArgb);
            byte[] px=new byte[w*h*4];
            Marshal.Copy(d.Scan0,px,0,px.Length);
            int l=w,r=0,t=h,b=0;
            for(int y=0;y<h;y++) for(int x=0;x<w;x++){
                int i=(w*y+x)*4+3;
                if(px[i]<100){px[i]=0;continue;}
                px[i]=255;
                l=Math.Min(x,l);r=Math.Max(x,r);t=Math.Min(y,t);b=Math.Max(y,b);
            }
            Marshal.Copy(px,0,d.Scan0,px.Length);small.UnlockBits(d);
            if(l<=0||t<=0||b>=h-1||r>=w-1||r-l>=250||b-t>=240)throw new Exception("Pose overflows: "+l+","+t+" - "+r+","+b);
            int offset=Math.Max(2-l,Math.Min(253-r,128-w/2));
            Bitmap output=new Bitmap(Size,Size);
            using(var g=Graphics.FromImage(output))g.DrawImageUnscaled(small,offset,241-b);
            return output;
        }
    }

    // torso, head, upper arm, claw, rear arm, near thigh, shin, far thigh, shin, X
    int[][] Poses(string act,string kind) {
        bool m=kind=="miner", ice=kind=="blackice";
        if(act=="idle")return new int[][]{
            new[]{0,0,0,0,0,0,0,0,0,0},
            new[]{1,3,-1,3,3,-2,2,-2,3,0},
            new[]{2,6,-3,6,6,-5,4,-4,4,0},
            new[]{1,2,1,2,1,-3,2,-2,1,0}
        };
        if(act=="move")return new int[][]{
            new[]{4,1,20,16,-17,-51,-31,34,37,0,12},
            new[]{5,5,12,5,-9,-29,-13,21,41,1,8},
            new[]{2,3,-4,-12,6,4,11,-22,35,0,5},
            new[]{3,-2,-23,-28,17,11,19,-20,-14,-1,3},
            new[]{6,6,-16,-22,12,10,35,-13,-4,0,4},
            new[]{3,5,0,-6,-3,-27,30,4,13,1,9}
        };
        if(act=="death")return new int[][]{
            new[]{-14,-23,-19,-30,-9,-9,9,-8,4,-1},
            new[]{-26,-19,-3,16,12,-46,45,-50,29,0},
            new[]{-59,-51,-13,-2,-2,-57,15,-71,12,10},
            ice ? new[]{-119,-110,-84,-31,-12,-48,-56,-60,-56,30} : new[]{-88,-91,-112,-87,-39,-66,-74,-83,-78,23}
        };
        if(m)return new int[][]{
            new[]{-4,3,20,17,-13,-7,6,-7,5,-2},
            new[]{-10,-6,41,30,-26,-13,11,-8,7,-4},
            new[]{-6,-2,27,-2,-4,-7,10,-17,-5,-1},
            new[]{14,8,-71,-19,-12,17,17,-28,-21,9},
            new[]{17,14,-42,8,13,13,21,-25,-15,7},
            new[]{8,8,3,16,5,4,8,-9,-3,3}
        };
        if(ice)return new int[][]{
            new[]{-5,-5,-21,-19,-20,-9,9,-6,8,-1},
            new[]{-15,-11,-62,-62,-53,-5,7,-5,4,-3},
            new[]{-20,-16,-96,-86,-69,0,0,-7,0,-4},
            new[]{23,23,-20,20,30,10,32,-39,22,4},
            new[]{26,25,-5,43,37,-19,51,-44,39,6},
            new[]{12,12,7,17,17,-10,22,-22,14,2}
        };
        return new int[][]{
            new[]{4,0,12,14,13,-9,10,-6,9,-1},
            new[]{10,1,35,34,26,-24,36,-29,20,-6},
            new[]{13,4,43,51,14,-32,42,-37,32,-8},
            new[]{23,9,45,39,-3,25,39,-39,-27,14},
            new[]{20,15,22,13,17,28,40,-34,-12,12},
            new[]{10,7,-8,-18,4,8,17,-16,4,5}
        };
    }
    public ExtraInfected(string root){this.root=root;}
    public string Run(bool preview) {
        using(var sheet=new Bitmap(6*165,12*156)){
            using(var g=Graphics.FromImage(sheet)){
                g.Clear(Color.FromArgb(98,119,131));
                int row=0;
                foreach(var kind in new[]{"miner","blackice","mask"}){
                    Rig(kind);
                    foreach(var action in new[]{"idle","move","attack","death"}){
                        string path=Path.Combine(root,"public/assets/north_extra",kind,action);
                        Directory.CreateDirectory(path);
                        var poses=Poses(action,kind);
                        for(int i=0;i<poses.Length;i++){
                            using(var frame=Frame(poses[i])){
                                frame.Save(Path.Combine(path,action+"_"+i+".png"),ImageFormat.Png);
                                g.DrawImage(frame,i*165,row*156,156,156);
                            }
                        }
                        row++;
                    }
                    src.Dispose();foreach(var a in parts)a.image.Dispose();parts.Clear();
                }
            }
            if(preview)using(var ms=new MemoryStream()){
                sheet.Save(ms,ImageFormat.Jpeg);return Convert.ToBase64String(ms.ToArray());
            }
            return "Staged 60 frames";
        }
    }
}
"@
Add-Type -TypeDefinition $source -ReferencedAssemblies @('System.Drawing.Common','System.Drawing.Primitives','System.Collections','System.Runtime.InteropServices','System.Private.Windows.Core','System.Private.Windows.GdiPlus')
[ExtraInfected]::new((Split-Path $PSScriptRoot -Parent)).Run($Preview.IsPresent)
