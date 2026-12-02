using System;
using System.Windows.Forms;

namespace ModuloTesoreria
{
    internal static class Program
    {
        [STAThread]
        static void Main()
        {
            ApplicationConfiguration.Initialize();
            Application.Run(new TesoreriaForm());
        }
    }
}