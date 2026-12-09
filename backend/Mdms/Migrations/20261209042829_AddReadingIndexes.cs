using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Mdms.Migrations
{
    /// <inheritdoc />
    public partial class AddReadingIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Readings_MeterId",
                table: "Readings");

            migrationBuilder.DropIndex(
                name: "IX_HourlyReadings_MeterId",
                table: "HourlyReadings");

            migrationBuilder.CreateIndex(
                name: "IX_Readings_Date",
                table: "Readings",
                column: "Date");

            migrationBuilder.CreateIndex(
                name: "IX_Readings_MeterId_Date",
                table: "Readings",
                columns: new[] { "MeterId", "Date" });

            migrationBuilder.CreateIndex(
                name: "IX_HourlyReadings_MeterId_Timestamp",
                table: "HourlyReadings",
                columns: new[] { "MeterId", "Timestamp" });

            migrationBuilder.CreateIndex(
                name: "IX_HourlyReadings_Timestamp",
                table: "HourlyReadings",
                column: "Timestamp");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Readings_Date",
                table: "Readings");

            migrationBuilder.DropIndex(
                name: "IX_Readings_MeterId_Date",
                table: "Readings");

            migrationBuilder.DropIndex(
                name: "IX_HourlyReadings_MeterId_Timestamp",
                table: "HourlyReadings");

            migrationBuilder.DropIndex(
                name: "IX_HourlyReadings_Timestamp",
                table: "HourlyReadings");

            migrationBuilder.CreateIndex(
                name: "IX_Readings_MeterId",
                table: "Readings",
                column: "MeterId");

            migrationBuilder.CreateIndex(
                name: "IX_HourlyReadings_MeterId",
                table: "HourlyReadings",
                column: "MeterId");
        }
    }
}
