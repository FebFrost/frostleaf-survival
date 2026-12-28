# CPU-only sprite assembly from the approved north-v3 atlas. Run with pwsh on Windows.
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing.Common,System.Drawing.Primitives,System.Private.Windows.Core,System.Private.Windows.GdiPlus -TypeDefinition @"
using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

public class NorthNPC {
    readonly string name, dest;
    readonly Bitmap sheet;
    readonly int x0, x1, anchor, sole, height;
    readonly int hip, neck, shoulder, shoulderY, split, knee, legWidth;
    readonly Point[] head, arm, coat;
    readonly bool cane, sling;
    const int U=3; // Oversample articulated cutouts before staging the final 256 px frame.
    Graphics g;
    float unit;
    static Point[] Poly(params int[] xy) {
        var pts=new Point[xy.Length/2];
        for(int i=0;i<pts.Length;i++) pts[i]=new Point(xy[2*i],xy[2*i+1]);
        return pts;
    }
    public NorthNPC(string root, string kind) {
        name=kind;
        dest=Path.Combine(root,"public/assets/north_extra",kind);
        cane=kind=="traveller"; sling=kind=="worker";
        sheet=new Bitmap(Path.Combine(root,"public/compare/north-v3",sling?"pair.png":"s2.png"));
        if(cane) {
            x0=1130; x1=1774; anchor=1437; sole=845; height=764;
            hip=693; neck=369; shoulder=1378; shoulderY=492; split=1419; knee=764; legWidth=95;
            head=Poly(1180,0,1760,0,1760,472,1610,472,1595,420,1520,419,1410,403,1350,394,1290,357,1180,357);
            arm=Poly(1330,493,1366,453,1402,451,1446,470,1446,503,1510,520,1580,519,1620,534,1620,881,1525,881,1525,605,1485,617,1478,633,1450,633,1390,604,1366,575);
            coat=Poly(1140,354,1289,354,1340,380,1607,397,1607,525,1514,525,1514,580,1515,724,1458,724,1458,748,1418,744,1400,739,1370,728,1339,734,1332,758,1180,758);
        } else if(sling) {
            x0=0; x1=620; anchor=334; sole=1101; height=923;
            hip=829; neck=453; shoulder=226; shoulderY=573; split=332; knee=997; legWidth=119;
            head=Poly(60,100,560,100,560,465,367,465,320,450,230,450,193,464,60,464);
            arm=Poly(146,530,184,530,203,523,235,523,279,551,287,581,268,802,264,846,249,862,196,874,147,854);
            coat=Poly(175,448,350,445,480,455,560,490,560,911,449,911,445,879,335,878,311,880,272,897,248,879,216,878,226,813,242,777,242,590,161,580);
        } else {
            x0=0; x1=580; anchor=330; sole=845; height=767;
            hip=685; neck=349; shoulder=250; shoulderY=450; split=315; knee=764; legWidth=97;
            head=Poly(80,0,567,0,567,359,457,361,396,350,327,351,301,362,252,355,205,355,80,360);
            arm=Poly(209,446,224,415,257,409,302,420,364,471,439,488,437,557,415,573,373,560,327,583,288,577,232,522);
            coat=Poly(101,355,290,346,490,340,491,537,424,537,464,726,304,734,290,725,263,711,230,733,138,733);
        }
        unit=194f/height;
    }
    // Downward local y; positive angles turn the figure clockwise.
    void Pivot(int x,int y,float angle) {
        g.TranslateTransform(x,y);g.RotateTransform(angle);g.TranslateTransform(-x,-y);
    }
    void Cut(Point[] mask) {
        var s=g.Save();
        using(var path=new GraphicsPath()) {
            path.AddPolygon(mask);g.SetClip(path,CombineMode.Intersect);
            g.DrawImage(sheet,new Rectangle(0,0,sheet.Width,sheet.Height),0,0,sheet.Width,sheet.Height,GraphicsUnit.Pixel);
        }
        g.Restore(s);
    }
    void Rect(int x,int y,int w,int h) {
        Cut(Poly(x,y,x+w,y,x+w,y+h,x,y+h));
    }
    void Leg(bool near,float stride,float lift,float bend) {
        var s=g.Save();
        int x=split+(near?-1:1)*legWidth/2;
        float shift=stride/unit;
        // Alternate heel strike and toe lift while the other boot remains grounded.
        g.TranslateTransform(shift,-lift/unit);
        Pivot(x,sole-10,-stride*.32f+bend*.18f);
        int width=legWidth-17;
        int hem=sling?876:720;
        int start=hem-(sling?68:45);
        using(var link=new Pen(Color.FromArgb(18,16,21),width+12))
        using(var pant=new Pen(sheet.GetPixel(x,knee-19),width)) {
            g.DrawLine(link,x-shift*.8f,start,x,knee+8);
            g.DrawLine(pant,x-shift*.8f,start,x,knee+8);
        }
        int l=near?split-legWidth-8:split;
        int r=near?split:split+legWidth+9;
        Rect(l,knee-17,r-l,sole-knee+28);
        g.Restore(s);
    }
    // Complete the coat behind the moving sleeve using the source cloth palette.
    void Backing(Point[] contour, int x, int y) {
        using(var shade=new SolidBrush(sheet.GetPixel(x,y)))
        using(var edge=new Pen(Color.FromArgb(24,20,23),8)) {
            g.DrawPolygon(edge,contour);
            g.FillPolygon(shade,contour);
        }
    }
    void Torso(float pitch,float nod,float swing,float push,float bob) {
        var s=g.Save();
        g.TranslateTransform(0,bob/unit);
        Pivot(anchor,hip,pitch);
        // Retain the original sling, hood, folded sleeves and knapsack silhouettes.
        Cut(coat);
        if (sling) {
            Backing(Poly(234,576,273,573,263,763,269,793,227,788),221,587);
        } else if (cane) {
            Backing(Poly(1320,520,1364,458,1429,457,1450,492,1495,524,1509,601,1432,624,1351,589),1340,664);
        } else {
            Backing(Poly(213,458,244,414,300,425,344,467,383,478,433,492,431,547,344,565,278,561,224,522),246,580);
        }
        var a=g.Save();
        g.TranslateTransform(push/unit,0);
        if (cane) {
            // The wrist turns the shaft while the elbow stays below the hood.
            float elbow=Math.Max(-14f,swing);
            Pivot(shoulder,shoulderY,elbow);
            var hand=g.Save();
            Pivot(1550,563,swing-elbow);
            Rect(1528,551,97,300);
            g.Restore(hand);
            g.SetClip(new Rectangle(1515,582,112,300),CombineMode.Exclude);
            Cut(arm);
        } else {
            Pivot(shoulder,shoulderY,swing);
            Cut(arm);
        }
        g.Restore(a);
        Pivot(anchor,neck,nod);
        Cut(head);
        g.Restore(s);
    }
    Bitmap Compose(string action,int i) {
        using(var work=new Bitmap(512*U,512*U)) {
            using(g=Graphics.FromImage(work)) {
                g.InterpolationMode=InterpolationMode.NearestNeighbor;
                g.PixelOffsetMode=PixelOffsetMode.Half;
                g.TranslateTransform(256*U,310*U);
                g.ScaleTransform(unit*U,unit*U);
                g.TranslateTransform(-anchor,-sole);
                if(action=="idle" && i==0) {
                    Rect(x0,sole-height,x1-x0,height);
                } else {
                    float pitch=0,nod=0,swing=0,push=0,bob=0,stride=0,lift=0,backLift=0,fall=0;
                    switch(action) {
                        case "idle":
                            pitch=new float[]{0,.5f,0,-.5f}[i];
                            nod=new float[]{0,1,1.5f,-1}[i];
                            swing=new float[]{0,-1,-2,1}[i];
                            bob=new float[]{0,1,2,1}[i];
                            break;
                        case "move":
                            pitch=(sling?6:cane?5:3)+new float[]{0,1,-1,0,1,-1}[i];
                            nod=new float[]{-3,-2,-4,-3,-2,-4}[i];
                            bob=new float[]{2,0,-1,2,0,-1}[i];
                            stride=new float[]{24,13,1,-10,1,13}[i]*(sling?.9f:1f);
                            lift=new float[]{0,0,0,0,7,5}[i];
                            backLift=new float[]{0,7,5,0,0,0}[i];
                            swing=cane?new float[]{-5,-6,-8,-12,-15,-10}[i]:(stride-7)*(sling?1.12f:.23f);
                            break;
                        case "attack":
                            pitch=new float[]{-5,-10,16,8}[i];
                            nod=new float[]{5,8,-10,-5}[i];
                            bob=new float[]{2,5,4,2}[i];
                            stride=new float[]{-1,-3,-7,-4}[i];
                            swing=cane?new float[]{-12,-31,-84,-43}[i]:
                                  sling?new float[]{24,40,-100,-51}[i]:new float[]{7,14,-35,-14}[i];
                            push=cane?0:sling?0:new float[]{-2,-4,13,6}[i];
                            break;
                        case "death":
                            pitch=new float[]{-12,-19,-9,1}[i];
                            nod=new float[]{-7,10,17,7}[i];
                            fall=new float[]{0,-18,-55,-89}[i];
                            bob=new float[]{0,15,13,10}[i];
                            stride=new float[]{3,8,4,0}[i];
                            lift=new float[]{3,7,9,9}[i];
                            swing=cane?new float[]{-14,-25,-15,0}[i]:sling?new float[]{-16,-39,-32,-8}[i]:-8;
                            Pivot(anchor,hip,fall);
                            break;
                    }
                    Leg(false,-stride,backLift,fall);
                    Leg(true,stride,lift,fall);
                    Torso(pitch,nod,swing,push,bob);
                }
            }
            using(var small=new Bitmap(512,512)) {
                using(var down=Graphics.FromImage(small)) {
                    down.InterpolationMode=InterpolationMode.HighQualityBicubic;
                    down.PixelOffsetMode=PixelOffsetMode.HighQuality;
                    down.DrawImage(work,0,0,512,512);
                }
                int left=512,right=0,top=512,bottom=0;
                for(int y=0;y<512;y++) for(int x=0;x<512;x++) if(small.GetPixel(x,y).A>=128) {
                    left=Math.Min(left,x);right=Math.Max(right,x);top=Math.Min(top,y);bottom=Math.Max(bottom,y);
                }
                int cx=action=="death" && i>=1 ? (left+right)/2 : 256;
                if(left<cx-126 || right>cx+125 || bottom-top>=240) throw new Exception(name+action+i+" would clip");
                return small.Clone(new Rectangle(cx-128,bottom-241,256,256),PixelFormat.Format32bppArgb);
            }
        }
    }
    public void Stage() {
        using(var check=new Bitmap(6*256,4*256))
        using(var preview=Graphics.FromImage(check)) {
            preview.Clear(Color.FromArgb(91,117,133));
            int row=0;
            foreach(string act in new[]{"idle","move","attack","death"}) {
                Directory.CreateDirectory(Path.Combine(dest,act));
                for(int i=0;i<(act=="move"?6:4);i++) using(var frame=Compose(act,i)) {
                    frame.Save(Path.Combine(dest,act,act+"_"+i+".png"),ImageFormat.Png);
                    preview.DrawImageUnscaled(frame,256*i,256*row);
                }
                row++;
            }
            if(Environment.GetEnvironmentVariable("NPC_PROOF")=="1")
                check.Save(Path.Combine(Path.GetDirectoryName(dest),"../../../scripts/extra_npc_"+name+".png"),ImageFormat.Png);
        }
        sheet.Dispose();
    }
}
"@
foreach($kind in "quilter","traveller","worker"){
    [NorthNPC]::new((Split-Path $PSScriptRoot), $kind).Stage()
}
